import { rawPrisma } from "@/lib/db";
import { describeLicense, graceDays } from "@/lib/license-check";

const DAY = 86400_000;

/** A subscription's price per month: months and days spread evenly; lifetime and free count 0. */
export function monthlyValue(s: { price: unknown; startDate: Date; endDate: Date | null }) {
  const price = Number(s.price);
  if (!s.endDate || price <= 0) return 0;
  const days = Math.max(1, Math.round((s.endDate.getTime() - s.startDate.getTime()) / DAY));
  return (price / days) * (365 / 12);
}

/** Each clinic with its stage, its current subscription, usage and last sign-in. */
export async function clinicsNow() {
  const [licenses, subs, grace, users, chambers, patients] = await Promise.all([
    rawPrisma.license.findMany({ orderBy: { id: "asc" } }),
    rawPrisma.subscription.findMany({ orderBy: [{ licenseId: "asc" }, { id: "desc" }], distinct: ["licenseId"] }),
    graceDays(),
    rawPrisma.user.findMany({ where: { licenseId: { not: null }, isSupport: false }, select: { licenseId: true, status: true, currentLogin: true } }),
    rawPrisma.chamber.groupBy({ by: ["licenseId"], _count: { _all: true } }),
    rawPrisma.patient.groupBy({ by: ["licenseId"], _count: { _all: true } }),
  ]);
  const sub = new Map(subs.map((s) => [s.licenseId, s]));
  const ch = new Map(chambers.map((c) => [c.licenseId, c._count._all]));
  const pt = new Map(patients.map((p) => [p.licenseId, p._count._all]));
  return licenses.map((l) => {
    const mine = users.filter((u) => u.licenseId === l.id);
    const lastLogin = mine.map((u) => (u.currentLogin ? Date.parse(u.currentLogin) : 0)).reduce((a, b) => Math.max(a, b), 0);
    const status = describeLicense(l, grace);
    const s = sub.get(l.id) ?? null;
    return {
      id: l.id,
      clinicName: l.clinicName,
      plan: l.plan,
      createdAt: l.createdAt,
      expiryDate: l.expiryDate,
      stage: status.stage,
      daysRemaining: status.daysRemaining,
      graceEnds: status.graceEnds,
      subscription: s,
      isTrial: s?.kind === "trial",
      // Paying now: working, and its current subscription has a price
      monthly: status.stage !== "expired" && status.stage !== "suspended" && s ? monthlyValue(s) : 0,
      lastLogin: lastLogin ? new Date(lastLogin) : null,
      usage: { users: mine.filter((u) => u.status === "active").length, chambers: ch.get(l.id) ?? 0, patients: pt.get(l.id) ?? 0 },
      limits: { users: l.maxUsers, chambers: l.maxChambers, patients: l.maxPatients },
    };
  });
}
export type ClinicNow = Awaited<ReturnType<typeof clinicsNow>>[number];

/** The limits a clinic is at or near (90% or more). */
export function nearLimits(c: ClinicNow) {
  return (["chambers", "users", "patients"] as const)
    .filter((k) => c.limits[k] && c.usage[k] >= Math.ceil(c.limits[k]! * 0.9))
    .map((k) => `${k} ${c.usage[k]}/${c.limits[k]}`);
}
