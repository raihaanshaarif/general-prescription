import { licenseStage } from "./license-stage";
import { AsyncLocalStorage } from "node:async_hooks";
import { Prisma, PrismaClient } from "@prisma/client";
import { CLINIC_MODELS, NoClinicError, SHARED_WITH_OWN_MODELS, refuseClinicIncludes, scopeQuery, scopeSharedQuery } from "./tenant-scope";

// Money is stored as exact DECIMAL(12,2) so sums in the database never drift.
// App code and JSON keep getting plain numbers, which hold 2-decimal amounts exactly enough.
const money = <F extends string>(field: F) => ({
  needs: { [field]: true } as Record<F, true>,
  compute: (row: Record<F, Prisma.Decimal>) => row[field].toNumber(),
});

function createClient() {
  return new PrismaClient().$extends({
    result: {
      inventoryItem: {
        price: {
          needs: { price: true },
          compute: (row: { price: Prisma.Decimal | null }) => (row.price === null ? null : row.price.toNumber()),
        },
      },
      patientLedger: {
        totalBilledAmount: money("totalBilledAmount"),
        totalPaidAmount: money("totalPaidAmount"),
        totalWrittenOffAmount: money("totalWrittenOffAmount"),
        totalDueAmount: money("totalDueAmount"),
      },
      bill: {
        subtotal: money("subtotal"),
        discountValue: money("discountValue"),
        netAmount: money("netAmount"),
        paidAmount: money("paidAmount"),
        dueAmount: money("dueAmount"),
      },
      paymentTransaction: { amount: money("amount") },
      billAdjustment: { adjustmentAmount: money("adjustmentAmount") },
      writeOff: { totalAmount: money("totalAmount") },
      investigationPrice: { price: money("price") },
      expense: { amount: money("amount") },
      ledgerAudit: {
        amount: money("amount"),
        previousBalance: money("previousBalance"),
        newBalance: money("newBalance"),
      },
    },
  });
}

// ---------------------------------------------------------------- which clinic is this request for

const explicitClinic = new AsyncLocalStorage<{ licenseId: number }>();

/**
 * Run work for one clinic outside a signed-in request: scripts, tests, and public pages such as a
 * shared prescription link, where the clinic comes from the record being opened.
 */
export function withLicense<T>(licenseId: number, fn: () => Promise<T>): Promise<T> {
  // Awaited inside: Prisma queries only run when awaited, and must run while the clinic is set
  return explicitClinic.run({ licenseId }, async () => await fn());
}

// The session is read once per request, however many queries the request makes.
type RequestSupport = { sessionId: number; realUserId: number; licenseId: number };
type RequestClinic = { licenseId: number | null; supportViewOnly: boolean; support: RequestSupport | null };
const sessionClinic = new WeakMap<object, Promise<RequestClinic>>();

async function requestLicenseId(): Promise<number | null> {
  return (await requestClinic()).licenseId;
}

/** During support with changes allowed, each change goes into the platform audit log (not the clinic's). */
async function recordSupportChange(model: string, operation: string, args: Record<string, unknown>) {
  if (explicitClinic.getStore()) return;
  const support = (await requestClinic()).support;
  if (!support) return;
  const where = args.where as { id?: unknown } | undefined;
  const id = typeof where?.id === "number" ? ` #${where.id}` : "";
  await rawPrisma.platformAuditLog.create({
    data: { superAdminId: support.realUserId, licenseId: support.licenseId, sessionId: support.sessionId, action: `${operation} ${model}${id}` },
  });
}

/** True while a super admin is inside a clinic for support without changes allowed. */
async function supportViewOnly(): Promise<boolean> {
  if (explicitClinic.getStore()) return false;
  return (await requestClinic()).supportViewOnly;
}

async function requestClinic(): Promise<RequestClinic> {
  let requestKey: object;
  try {
    const { headers } = await import("next/headers");
    requestKey = await headers();
  } catch {
    return { licenseId: null, supportViewOnly: false, support: null }; // not inside a request
  }
  let found = sessionClinic.get(requestKey);
  if (!found) {
    found = import("./auth")
      .then(({ auth }) => auth())
      .then((session) => {
        const user = session?.user as { licenseId?: unknown; support?: RequestSupport & { canWrite?: boolean } } | undefined;
        const id = Number(user?.licenseId);
        return {
          licenseId: Number.isInteger(id) && id > 0 ? id : null,
          supportViewOnly: !!user?.support && !user.support.canWrite,
          support: user?.support ? { sessionId: user.support.sessionId, realUserId: user.support.realUserId, licenseId: user.support.licenseId } : null,
        };
      });
    sessionClinic.set(requestKey, found);
  }
  return found;
}

/** The clinic the current request or withLicense() block works for, or null when there is none. */
async function maybeLicenseId(): Promise<number | null> {
  return explicitClinic.getStore()?.licenseId ?? (await requestLicenseId());
}

/** The clinic (license) the current request or withLicense() block works for. Throws when there is none. */
export async function currentLicenseId(): Promise<number> {
  const id = await maybeLicenseId();
  if (!id) throw new NoClinicError();
  return id;
}

// ---------------------------------------------------------------- read-only clinics

const WRITES = new Set(["create", "createMany", "createManyAndReturn", "update", "updateMany", "updateManyAndReturn", "upsert", "delete", "deleteMany"]);

const LIST_READS = new Set(["findMany", "findFirst", "findFirstOrThrow", "count", "groupBy", "aggregate"]);

/** Thrown on a change while a super admin is in a clinic for support without changes allowed. */
export class SupportViewOnlyError extends Error {
  constructor() {
    super("Support view is read-only. Allow changes first.");
    this.name = "SupportViewOnlyError";
  }
}

/** Thrown on a change to a clinic whose subscription ended and whose grace days are over (locked). */
export class ReadOnlyClinicError extends Error {
  constructor() {
    super("This clinic's subscription has ended. Renew it to continue.");
    this.name = "ReadOnlyClinicError";
  }
}

// Asked on every write, so each clinic's answer is kept for a few seconds; the super admin's
// changes clear it (forgetClinicState).
const READ_ONLY_MS = 15_000;
const readOnlyCache = new Map<number, { readOnly: boolean; at: number }>();

export async function clinicReadOnly(licenseId: number): Promise<boolean> {
  const hit = readOnlyCache.get(licenseId);
  if (hit && Date.now() - hit.at < READ_ONLY_MS) return hit.readOnly;
  const [license, platform] = await Promise.all([
    rawPrisma.license.findUnique({ where: { id: licenseId }, select: { isActive: true, expiryDate: true } }),
    rawPrisma.platformSettings.findUnique({ where: { id: 1 }, select: { graceDays: true } }),
  ]);
  // Past its grace days the clinic is locked; this also stops changes from any session still open
  const readOnly = !!license && licenseStage(license, platform?.graceDays ?? 7).stage === "expired";
  readOnlyCache.set(licenseId, { readOnly, at: Date.now() });
  return readOnly;
}

export function forgetClinicState(licenseId?: number) {
  if (licenseId === undefined) readOnlyCache.clear();
  else readOnlyCache.delete(licenseId);
}

// ---------------------------------------------------------------- clients

const globalForPrisma = globalThis as unknown as {
  rawPrisma: ReturnType<typeof createClient> | undefined;
};

/**
 * Database access with no clinic limit. Only for code that works across clinics on purpose:
 * sign-in and session checks, the super admin panel, usernames (unique across the whole app)
 * and opening a shared prescription link. Everything else uses `prisma`.
 */
export const rawPrisma = globalForPrisma.rawPrisma ?? createClient();
if (process.env.NODE_ENV !== "production") globalForPrisma.rawPrisma = rawPrisma;

/**
 * The app's database client. Every query on clinic data is limited to the signed-in user's clinic
 * (see tenant-scope.ts); shared lists such as medicines and diagnoses are read as they are.
 * Raw SQL ($queryRaw, $executeRaw) is not limited: don't use it on clinic tables.
 */
export const prisma = rawPrisma.$extends({
  name: "clinic-scope",
  query: {
    $allModels: {
      async $allOperations({ model, operation, args, query }) {
        // Clinic rows can't be read through a shared table, where they wouldn't be limited
        if (!CLINIC_MODELS.has(model)) refuseClinicIncludes(model, args as Record<string, unknown>);
        if (SHARED_WITH_OWN_MODELS.has(model)) {
          return query(scopeSharedQuery(model, operation, args as Record<string, unknown>, await maybeLicenseId()) as typeof args);
        }
        if (!CLINIC_MODELS.has(model)) return query(args);
        const licenseId = await currentLicenseId();
        if (WRITES.has(operation) && model !== "AuditLog") {
          if (await supportViewOnly()) throw new SupportViewOnlyError();
          if (await clinicReadOnly(licenseId)) throw new ReadOnlyClinicError();
          await recordSupportChange(model, operation, args as Record<string, unknown>);
        }
        // The clinic's hidden Support login is never listed or counted
        if (model === "User" && LIST_READS.has(operation)) {
          const a = args as { where?: object };
          a.where = a.where ? { AND: [a.where, { isSupport: false }] } : { isSupport: false };
        }
        return query(scopeQuery(model, operation, args as Record<string, unknown>, licenseId) as typeof args);
      },
    },
  },
});
