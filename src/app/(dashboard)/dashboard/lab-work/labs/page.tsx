import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { auditView, isClinicManager } from "@/lib/access";
import { clinicDayStart, dateKey } from "@/lib/clinic-time";
import { labExpenses, vendorTotals } from "@/lib/lab-accounts";
import { labPerformance } from "@/lib/lab-stats";
import { formatCurrency } from "@/lib/utils";
import { LabVendorForm } from "@/components/lab/lab-vendor-forms";

/** Every lab the clinic uses: what is owed to each, what was paid, and how well they work. */
export default async function LabsPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const user = session.user as any;
  if (!isClinicManager(user)) redirect("/dashboard/lab-work");
  await auditView(user, "view /dashboard/lab-work/labs");

  const monthStart = clinicDayStart(`${dateKey().slice(0, 7)}-01`);
  const [vendors, totals, perf, paidMonth, atLab] = await Promise.all([
    prisma.labVendor.findMany({ orderBy: [{ isActive: "desc" }, { name: "asc" }] }),
    vendorTotals(),
    labPerformance(),
    labExpenses({ gte: monthStart }, null),
    prisma.labCase.groupBy({ by: ["vendorId"], where: { status: { in: ["sent", "trial"] } }, _count: true }),
  ]);
  const owed = Array.from(totals.values()).reduce((s, t) => s + Math.max(0, t.due), 0);
  const credit = Array.from(totals.values()).reduce((s, t) => s + t.credit, 0);
  const paid = paidMonth.reduce((s, r) => s + r.amount, 0);
  const out = new Map(atLab.map((a) => [a.vendorId, a._count]));

  const stat = (label: string, value: string, tone = "text-slate-900 dark:text-slate-100") => (
    <div className="stat-card">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">{label}</p>
      <p className={`text-xl font-bold ${tone}`}>{value}</p>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="page-header flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link href="/dashboard/lab-work" className="mb-1 inline-flex items-center gap-1 text-[12px] text-slate-500 hover:underline">
            <ArrowLeft size={12} /> Lab Work
          </Link>
          <h1 className="page-title">Labs and payments</h1>
          <p className="page-subtitle">What you owe each lab, what you paid, and how each one performs</p>
        </div>
        <LabVendorForm />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {stat("Owed to labs", formatCurrency(owed), owed > 0 ? "text-red-600 dark:text-red-300" : "text-slate-500")}
        {stat("Paid to labs this month", formatCurrency(paid))}
        {stat("Credit with labs", formatCurrency(credit), credit > 0 ? "text-emerald-700 dark:text-emerald-300" : "text-slate-500")}
      </div>

      <div className="card p-0">
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Lab</th>
                <th className="text-right">At the lab</th>
                <th className="text-right">Billed</th>
                <th className="text-right">Paid</th>
                <th className="text-right">Owed</th>
                <th className="text-right" title="Average days from sent to received, last 12 months">Turnaround</th>
                <th className="text-right" title="Work received after its due date, last 12 months">Late</th>
                <th className="text-right" title="Cases that needed a remake, last 12 months">Remakes</th>
              </tr>
            </thead>
            <tbody>
              {vendors.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">No labs yet. Add the labs you send work to.</td>
                </tr>
              ) : (
                vendors.map((v) => {
                  const t = totals.get(v.id);
                  const p = perf.get(v.id);
                  return (
                    <tr key={v.id} className={v.isActive ? "" : "opacity-60"}>
                      <td>
                        <Link href={`/dashboard/lab-work/labs/${v.id}`} className="font-medium text-slate-900 hover:underline dark:text-slate-100">{v.name}</Link>
                        {!v.isActive && <span className="badge badge-neutral ml-2">Not in use</span>}
                        {(v.contactPerson || v.phone) && <div className="text-[11px] text-slate-400">{[v.contactPerson, v.phone].filter(Boolean).join(" · ")}</div>}
                      </td>
                      <td className="text-right">{out.get(v.id) ?? 0}</td>
                      <td className="text-right">{formatCurrency(t?.billed ?? 0)}</td>
                      <td className="text-right">{formatCurrency(t?.paid ?? 0)}{t && t.credit > 0 && <div className="text-[11px] text-emerald-700 dark:text-emerald-300">{formatCurrency(t.credit)} credit</div>}</td>
                      <td className={`text-right font-medium ${t && t.due > 0 ? "text-red-600 dark:text-red-300" : "text-slate-400"}`}>{formatCurrency(Math.max(0, t?.due ?? 0))}</td>
                      <td className="text-right">{p?.avgDays != null ? `${p.avgDays} days` : "-"}</td>
                      <td className="text-right">{p?.latePct != null ? `${p.latePct}%` : "-"}</td>
                      <td className="text-right">{p?.remakePct != null ? `${p.remakePct}%` : "-"}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
