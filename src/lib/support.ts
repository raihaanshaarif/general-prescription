import bcrypt from "bcryptjs";
// The database is loaded on first use: auth.ts uses asSupport in edge middleware, where Prisma can't run.
type RawPrisma = typeof import("@/lib/db")["rawPrisma"];
let rawPrismaPromise: Promise<RawPrisma> | null = null;
function getRawPrisma(): Promise<RawPrisma> {
  if (!rawPrismaPromise) rawPrismaPromise = import("@/lib/db").then((m) => m.rawPrisma);
  return rawPrismaPromise;
}

/**
 * Support access: a super admin works inside a clinic as that clinic's hidden "Support" login.
 *
 * - View only unless changes were allowed, with a reason. Sessions last SUPPORT_MINUTES.
 * - The Support login is never listed, never counted against the clinic's limits, and can't sign in.
 * - Nothing goes into the clinic's own audit log and the clinic is not notified: pages opened and
 *   changes made are recorded in the platform audit log, which only super admins see.
 * - Records changed with changes allowed name "Support" as their author where the app shows one,
 *   so the clinic's history stays truthful (it never names one of their own staff).
 */
export const SUPPORT_MINUTES = 30;

// Web Crypto, not node:crypto: this module is reached from auth.ts, which also loads in the edge middleware
const randomHex = (bytes: number) => Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, "0")).join("");

/** The clinic's hidden Support login, made the first time it is needed. */
export async function supportUser(licenseId: number) {
  const rawPrisma = await getRawPrisma();
  const found = await rawPrisma.user.findFirst({ where: { licenseId, isSupport: true }, select: { id: true } });
  if (found) return found;
  return rawPrisma.user.create({
    data: {
      licenseId,
      isSupport: true,
      username: `support.${licenseId}.${randomHex(6)}`,
      // Nobody knows this password; the login also refuses support logins outright
      password: await bcrypt.hash(randomHex(32), 10),
      firstName: "Support",
      lastName: "",
      userType: "admin",
      status: "active",
    },
    select: { id: true },
  });
}

export type ActiveSupport = {
  sessionId: number;
  licenseId: number;
  clinicName: string;
  canWrite: boolean;
  until: number;
  supportUserId: number;
};

/** A support session that belongs to this super admin and is still running, or null. */
export async function activeSupport(sessionId: number, superAdminId: number): Promise<ActiveSupport | null> {
  const rawPrisma = await getRawPrisma();
  const s = await rawPrisma.supportSession.findUnique({ where: { id: sessionId } });
  if (!s || s.superAdminId !== superAdminId || s.endedAt || s.endsAt.getTime() <= Date.now()) return null;
  const [license, user] = await Promise.all([
    rawPrisma.license.findUnique({ where: { id: s.licenseId }, select: { clinicName: true } }),
    supportUser(s.licenseId),
  ]);
  if (!license) return null;
  return { sessionId: s.id, licenseId: s.licenseId, clinicName: license.clinicName, canWrite: s.canWrite, until: s.endsAt.getTime(), supportUserId: user.id };
}

/** One line in the platform audit log. */
export async function platformAudit(entry: {
  superAdminId: number | null;
  licenseId?: number | null;
  sessionId?: number | null;
  action: string;
  detail?: string | null;
  patientId?: number | null;
  ip?: string | null;
}) {
  const rawPrisma = await getRawPrisma();
  return rawPrisma.platformAuditLog.create({
    data: {
      superAdminId: entry.superAdminId,
      licenseId: entry.licenseId ?? null,
      sessionId: entry.sessionId ?? null,
      action: entry.action,
      detail: entry.detail ?? null,
      patientId: entry.patientId ?? null,
      ip: entry.ip ?? null,
    },
  });
}

/** The support part of a session user, when the super admin is working inside a clinic. */
export type SessionSupport = { sessionId: number; realUserId: number; canWrite: boolean; until: number; clinicName: string; licenseId: number };
export const sessionSupport = (user: unknown): SessionSupport | null => ((user as { support?: SessionSupport } | undefined)?.support ?? null);

/**
 * While a super admin works inside a clinic, the session shows the app that clinic's hidden
 * Support admin, and carries who is really behind it. Changes the session user in place.
 */
export function asSupport(user: Record<string, unknown>, token: { userType?: unknown; id?: unknown; support?: unknown }) {
  const support = token.support as ActiveSupport | null | undefined;
  if (token.userType !== "superadmin" || !support) return user;
  Object.assign(user, {
    id: support.supportUserId,
    userType: "admin",
    licenseId: support.licenseId,
    firstName: "Support",
    lastName: "",
    doctorId: null,
    practicesAsDoctor: false,
    mustChangePassword: false,
    activeChamberId: null,
    activeChamberName: null,
    support: {
      sessionId: support.sessionId,
      realUserId: Number(token.id),
      canWrite: support.canWrite,
      until: support.until,
      clinicName: support.clinicName,
      licenseId: support.licenseId,
    } satisfies SessionSupport,
  });
  return user;
}
