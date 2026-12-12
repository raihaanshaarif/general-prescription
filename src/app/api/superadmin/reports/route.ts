import { NextRequest, NextResponse } from "next/server";
import { rawPrisma } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/superadmin";
import { clinicsNow } from "@/lib/platform-metrics";

const DAY = 86400_000;
const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

/**
 * GET ?months=12: finance reports. Month by month (collected, invoiced, new clinics, clinics lost),
 * recurring revenue by package, renewals coming up, trial conversion and the clinics that pay most.
 */
export async function GET(req: NextRequest) {
  const caller = await requireSuperAdmin("reports");
  if (caller instanceof NextResponse) return caller;
  const months = Math.min(36, Math.max(3, Number(req.nextUrl.searchParams.get("months")) || 12));
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() - months + 1, 1);

  const [clinics, payments, invoices, subs] = await Promise.all([
    clinicsNow(),
    rawPrisma.platformPayment.findMany({ where: { reversedAt: null }, select: { licenseId: true, date: true, amount: true } }),
    rawPrisma.platformInvoice.findMany({ where: { voidedAt: null }, select: { licenseId: true, issueDate: true, total: true, subscriptionId: true } }),
    rawPrisma.subscription.findMany({ orderBy: { id: "asc" }, select: { id: true, licenseId: true, packageName: true, kind: true, price: true } }),
  ]);

  // Month by month
  const keys: string[] = [];
  for (let i = 0; i < months; i++) keys.push(monthKey(new Date(start.getFullYear(), start.getMonth() + i, 1)));
  const series = new Map(keys.map((k) => [k, { month: k, collected: 0, invoiced: 0, newClinics: 0, lostClinics: 0 }]));
  for (const p of payments) series.get(monthKey(p.date)) && (series.get(monthKey(p.date))!.collected += Number(p.amount));
  for (const i of invoices) series.get(monthKey(i.issueDate)) && (series.get(monthKey(i.issueDate))!.invoiced += Number(i.total));
  for (const c of clinics) {
    series.get(monthKey(c.createdAt)) && series.get(monthKey(c.createdAt))!.newClinics++;
    // Lost: locked after its grace days, never renewed; counted in the month it locked
    if (c.stage === "expired" && c.graceEnds) series.get(monthKey(c.graceEnds)) && series.get(monthKey(c.graceEnds))!.lostClinics++;
  }

  // Recurring revenue by package (clinics working now)
  const byPackage = new Map<string, { packageName: string; clinics: number; monthly: number }>();
  for (const c of clinics) {
    if (c.stage === "expired" || c.stage === "suspended") continue;
    const g = byPackage.get(c.plan) ?? { packageName: c.plan, clinics: 0, monthly: 0 };
    g.clinics++;
    g.monthly += c.monthly;
    byPackage.set(c.plan, g);
  }

  // Renewals coming up, with what they are worth at their current price
  const renewals = clinics
    .filter((c) => c.stage !== "suspended" && c.expiryDate && c.expiryDate.getTime() >= now.getTime() - 0 && c.expiryDate.getTime() <= now.getTime() + 90 * DAY)
    .sort((a, b) => a.expiryDate!.getTime() - b.expiryDate!.getTime())
    .map((c) => ({
      id: c.id,
      clinicName: c.clinicName,
      plan: c.plan,
      expiryDate: c.expiryDate,
      days: Math.ceil((c.expiryDate!.getTime() - now.getTime()) / DAY),
      value: Number(c.subscription?.price ?? 0),
      trial: c.isTrial,
    }));
  const renewalWindows = [30, 60, 90].map((d) => {
    const due = renewals.filter((r) => r.days <= d);
    return { days: d, clinics: due.length, value: due.reduce((s, r) => s + r.value, 0) };
  });

  // Trials: how many went on to a paid package
  const trialClinics = new Set(subs.filter((s) => s.kind === "trial").map((s) => s.licenseId));
  const converted = new Set(
    subs.filter((s) => trialClinics.has(s.licenseId) && s.kind !== "trial" && Number(s.price) > 0 && subs.some((t) => t.licenseId === s.licenseId && t.kind === "trial" && t.id < s.id)).map((s) => s.licenseId)
  );

  // Who has paid the most (all time)
  const paidBy = new Map<number, number>();
  for (const p of payments) paidBy.set(p.licenseId, (paidBy.get(p.licenseId) ?? 0) + Number(p.amount));
  const top = clinics
    .map((c) => ({ id: c.id, clinicName: c.clinicName, plan: c.plan, paid: paidBy.get(c.id) ?? 0 }))
    .filter((c) => c.paid > 0)
    .sort((a, b) => b.paid - a.paid)
    .slice(0, 10);

  const mrr = clinics.reduce((s, c) => s + c.monthly, 0);
  const working = clinics.filter((c) => !["expired", "suspended"].includes(c.stage)).length;
  return NextResponse.json({
    figures: {
      mrr: Math.round(mrr),
      arr: Math.round(mrr * 12),
      working,
      averagePerClinic: working ? Math.round(mrr / working) : 0,
      trials: trialClinics.size,
      trialsConverted: converted.size,
      conversionPct: trialClinics.size ? Math.round((converted.size / trialClinics.size) * 100) : null,
      lostInPeriod: Array.from(series.values()).reduce((s, m) => s + m.lostClinics, 0),
      collectedInPeriod: Array.from(series.values()).reduce((s, m) => s + m.collected, 0),
    },
    months: Array.from(series.values()),
    byPackage: Array.from(byPackage.values()).map((p) => ({ ...p, monthly: Math.round(p.monthly) })).sort((a, b) => b.monthly - a.monthly),
    renewals,
    renewalWindows,
    top,
  });
}
