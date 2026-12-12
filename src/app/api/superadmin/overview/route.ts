import { NextResponse } from "next/server";
import { rawPrisma } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/superadmin";
import { canUse } from "@/lib/platform-roles";
import { clinicBalances } from "@/lib/platform-billing";
import { clinicsNow, nearLimits } from "@/lib/platform-metrics";

const DAY = 86400_000;

/** GET: the platform at a glance, and the lists that need someone to act. */
export async function GET() {
  const caller = await requireSuperAdmin("dashboard");
  if (caller instanceof NextResponse) return caller;
  const money = canUse(caller.role, "billing");
  const now = Date.now();
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);

  const [clinics, balances, paidMonth, invoicedMonth, dbSize, totals] = await Promise.all([
    clinicsNow(),
    clinicBalances(),
    rawPrisma.platformPayment.aggregate({ where: { reversedAt: null, date: { gte: monthStart } }, _sum: { amount: true } }),
    rawPrisma.platformInvoice.aggregate({ where: { voidedAt: null, issueDate: { gte: monthStart } }, _sum: { total: true } }),
    rawPrisma.$queryRaw<{ size: bigint }[]>`SELECT pg_database_size(current_database()) AS size`,
    Promise.all([rawPrisma.patient.count(), rawPrisma.appointment.count(), rawPrisma.user.count({ where: { licenseId: { not: null }, isSupport: false, status: "active" } })]),
  ]);

  const count = (stage: string) => clinics.filter((c) => c.stage === stage).length;
  const mrr = clinics.reduce((s, c) => s + c.monthly, 0);
  const row = (c: (typeof clinics)[number], extra: Record<string, unknown> = {}) => ({ id: c.id, clinicName: c.clinicName, plan: c.plan, ...extra });
  const within = (d: Date | null, days: number) => !!d && d.getTime() >= now && d.getTime() <= now + days * DAY;

  return NextResponse.json({
    figures: {
      clinics: clinics.length,
      working: clinics.filter((c) => ["active", "expiring", "grace"].includes(c.stage)).length,
      trials: clinics.filter((c) => c.isTrial && c.stage !== "expired").length,
      expiring30: clinics.filter((c) => c.stage !== "suspended" && within(c.expiryDate, 30)).length,
      grace: count("grace"),
      locked: count("expired"),
      suspended: count("suspended"),
      newThisMonth: clinics.filter((c) => c.createdAt >= monthStart).length,
      ...(money && {
        mrr: Math.round(mrr),
        arr: Math.round(mrr * 12),
        collectedThisMonth: Number(paidMonth._sum.amount ?? 0),
        invoicedThisMonth: Number(invoicedMonth._sum.total ?? 0),
        owed: Array.from(balances.values()).reduce((s, b) => s + b.due, 0),
        overdue: Array.from(balances.values()).reduce((s, b) => s + b.overdue, 0),
      }),
    },
    act: {
      expiring: clinics
        .filter((c) => c.stage !== "suspended" && within(c.expiryDate, 30))
        .sort((a, b) => a.expiryDate!.getTime() - b.expiryDate!.getTime())
        .map((c) => row(c, { expiryDate: c.expiryDate, trial: c.isTrial })),
      grace: clinics.filter((c) => c.stage === "grace").map((c) => row(c, { expiryDate: c.expiryDate, graceEnds: c.graceEnds })),
      locked: clinics.filter((c) => c.stage === "expired").map((c) => row(c, { expiryDate: c.expiryDate })),
      overdue: money
        ? clinics
            .filter((c) => (balances.get(c.id)?.overdue ?? 0) > 0)
            .sort((a, b) => balances.get(b.id)!.overdue - balances.get(a.id)!.overdue)
            .map((c) => row(c, { overdue: balances.get(c.id)!.overdue }))
        : [],
      nearLimits: clinics.map((c) => ({ c, near: nearLimits(c) })).filter((x) => x.near.length).map(({ c, near }) => row(c, { near })),
      quiet: clinics
        .filter((c) => ["active", "expiring", "grace"].includes(c.stage) && (!c.lastLogin || c.lastLogin.getTime() < now - 14 * DAY))
        .map((c) => row(c, { lastLogin: c.lastLogin })),
    },
    system: {
      databaseMb: Math.round(Number(dbSize[0]?.size ?? 0) / 1048576),
      patients: totals[0],
      appointments: totals[1],
      activeLogins: totals[2],
    },
  });
}
