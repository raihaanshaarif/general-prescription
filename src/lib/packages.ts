import { z } from "zod";
import { rawPrisma } from "@/lib/db";
import { clearLicenseCache } from "@/lib/license-check";
import { FEATURE_KEYS } from "@/lib/license-stage";
import { endOfDay, startOfDay } from "@/lib/superadmin";
import { createInvoice } from "@/lib/platform-billing";

const dayLabel = (key: string) => new Date(`${key}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

const limit = z.number().int().min(1, "A limit must be at least 1, or empty for no limit").max(1_000_000).nullable();
const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2027-12-31");

export const packageSchema = z
  .object({
    name: z.string().trim().min(2, "Name the package").max(100),
    description: z.string().trim().max(500).nullable().optional(),
    price: z.number().min(0).max(100_000_000),
    durationUnit: z.enum(["days", "months", "lifetime"]),
    durationValue: z.number().int().min(1).max(1200).nullable(),
    maxChambers: limit,
    maxUsers: limit,
    maxPatients: limit,
    allFeatures: z.boolean(),
    features: z.array(z.enum(FEATURE_KEYS as [string, ...string[]])).default([]),
    isTrial: z.boolean().default(false),
    isActive: z.boolean().default(true),
    sortOrder: z.number().int().min(0).max(1000).default(0),
  })
  .refine((p) => p.durationUnit === "lifetime" || !!p.durationValue, { message: "Say how many days or months", path: ["durationValue"] });
export type PackageInput = z.infer<typeof packageSchema>;

export const applyPackageSchema = z.object({
  packageId: z.number().int().positive("Pick a package"),
  /** now: starts today; renew: continues from the current end date (or today if already past) */
  start: z.enum(["now", "renew", "date"]).default("renew"),
  startDate: dateOnly.optional(),
  /** The price for this clinic; empty takes the package's */
  price: z.number().min(0).max(100_000_000).nullable().optional(),
  note: z.string().trim().max(500).nullable().optional(),
  /** Bill the clinic for it (when the price is above zero). Default yes. */
  invoice: z.boolean().default(true),
});

export const platformSettingsSchema = z.object({
  graceDays: z.number().int().min(0).max(90),
  companyName: z.string().trim().max(200).nullable().optional(),
  companyAddress: z.string().trim().max(500).nullable().optional(),
  companyPhone: z.string().trim().max(60).nullable().optional(),
  companyEmail: z.string().trim().max(200).nullable().optional(),
  paymentNote: z.string().trim().max(1000).nullable().optional(),
  invoiceDueDays: z.number().int().min(0).max(90).optional(),
});

/** The last day of a package that starts on `start` (a date-only YYYY-MM-DD), or null for lifetime. */
export function endDateFor(pkg: { durationUnit: string; durationValue: number | null }, start: string): string | null {
  if (pkg.durationUnit === "lifetime" || !pkg.durationValue) return null;
  const [y, m, d] = start.split("-").map(Number);
  const s = new Date(Date.UTC(y, m - 1, d));
  if (pkg.durationUnit === "days") s.setUTCDate(s.getUTCDate() + pkg.durationValue - 1);
  else {
    // Months: the day before the same date N months on (1 Jan + 1 month ends 31 Jan)
    const target = new Date(Date.UTC(y, m - 1 + pkg.durationValue, 1));
    const lastOfMonth = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
    // A start day the end month doesn't have (31 Jan + 1 month) ends on that month's last day
    if (d > lastOfMonth) target.setUTCDate(lastOfMonth);
    else target.setUTCDate(d - 1);
    return target.toISOString().slice(0, 10);
  }
  return s.toISOString().slice(0, 10);
}

const dayKey = (d: Date) => d.toLocaleDateString("en-CA");
const nextDay = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
};

export function durationLabel(p: { durationUnit: string; durationValue: number | null }) {
  if (p.durationUnit === "lifetime") return "Lifetime";
  const n = p.durationValue ?? 0;
  if (p.durationUnit === "months") return n === 12 ? "1 year" : n % 12 === 0 ? `${n / 12} years` : `${n} month${n === 1 ? "" : "s"}`;
  return `${n} day${n === 1 ? "" : "s"}`;
}

export class PackageError extends Error {}

/**
 * Put a clinic on a package: records a subscription with the package's terms as they are today,
 * and makes them the clinic's terms (limits, features, dates). Takes effect on its next request.
 * Nothing the clinic has is removed when the new limits are lower; only new ones are refused.
 */
export async function applyPackage(licenseId: number, input: z.input<typeof applyPackageSchema>, by: number | null) {
  const [license, pkg] = await Promise.all([
    rawPrisma.license.findUnique({ where: { id: licenseId } }),
    rawPrisma.package.findUnique({ where: { id: input.packageId } }),
  ]);
  if (!license) throw new PackageError("Clinic not found");
  if (!pkg) throw new PackageError("Package not found");

  const today = dayKey(new Date());
  let start = today;
  if (input.start === "date") {
    if (!input.startDate) throw new PackageError("Pick the start date");
    start = input.startDate;
  } else if (input.start === "renew" && license.expiryDate) {
    const after = nextDay(dayKey(license.expiryDate));
    if (after > today) start = after;
  }
  const end = endDateFor(pkg, start);
  const previous = await rawPrisma.subscription.findFirst({ where: { licenseId }, orderBy: { id: "desc" } });
  const kind = pkg.isTrial ? "trial" : !previous ? "new" : previous.packageId === pkg.id && input.start === "renew" ? "renewal" : "change";

  const result = await rawPrisma.$transaction(async (tx) => {
    const sub = await tx.subscription.create({
      data: {
        licenseId,
        packageId: pkg.id,
        packageName: pkg.name,
        price: input.price ?? pkg.price,
        startDate: startOfDay(start),
        endDate: end ? endOfDay(end) : null,
        maxChambers: pkg.maxChambers,
        maxUsers: pkg.maxUsers,
        maxPatients: pkg.maxPatients,
        allFeatures: pkg.allFeatures,
        features: pkg.features,
        kind,
        note: input.note || null,
        createdBy: by,
      },
    });
    const updated = await tx.license.update({
      where: { id: licenseId },
      data: {
        plan: pkg.name,
        startDate: startOfDay(start),
        expiryDate: end ? endOfDay(end) : null,
        maxChambers: pkg.maxChambers,
        maxUsers: pkg.maxUsers,
        maxPatients: pkg.maxPatients,
        allFeatures: pkg.allFeatures,
        features: pkg.features,
      },
    });
    // The bill for it, paid at once from any credit the clinic has
    const price = Number(sub.price);
    const invoice =
      input.invoice !== false && price > 0
        ? await createInvoice(
            {
              licenseId,
              subscriptionId: sub.id,
              description: `${pkg.name}: ${dayLabel(start)} to ${end ? dayLabel(end) : "lifetime"}`,
              amount: price,
              discount: 0,
              note: input.note || null,
            },
            by,
            tx
          )
        : null;
    return { subscription: sub, license: updated, invoice };
  });
  clearLicenseCache(licenseId);
  return result;
}

/** How much of its limits a clinic uses. */
export async function clinicUsage(licenseIds?: number[]) {
  const where = licenseIds ? { licenseId: { in: licenseIds } } : { licenseId: { not: null } };
  const [users, chambers, patients] = await Promise.all([
    rawPrisma.user.groupBy({ by: ["licenseId"], where: { ...where, status: "active", isSupport: false }, _count: { _all: true } }),
    rawPrisma.chamber.groupBy({ by: ["licenseId"], where: licenseIds ? { licenseId: { in: licenseIds } } : {}, _count: { _all: true } }),
    rawPrisma.patient.groupBy({ by: ["licenseId"], where: licenseIds ? { licenseId: { in: licenseIds } } : {}, _count: { _all: true } }),
  ]);
  const usage = new Map<number, { users: number; chambers: number; patients: number }>();
  const get = (id: number) => usage.get(id) ?? usage.set(id, { users: 0, chambers: 0, patients: 0 }).get(id)!;
  for (const u of users) if (u.licenseId) get(u.licenseId).users = u._count._all;
  for (const c of chambers) get(c.licenseId).chambers = c._count._all;
  for (const p of patients) get(p.licenseId).patients = p._count._all;
  return usage;
}

/** Clinics whose latest subscription is still the one recorded when packages were introduced. */
export async function legacyClinicIds(): Promise<number[]> {
  const latest = await rawPrisma.subscription.findMany({ orderBy: [{ licenseId: "asc" }, { id: "desc" }], distinct: ["licenseId"], select: { licenseId: true, kind: true } });
  return latest.filter((s) => s.kind === "legacy").map((s) => s.licenseId);
}
