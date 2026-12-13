"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { BarChart3, Download } from "lucide-react";

type Month = { month: string; collected: number; invoiced: number; newClinics: number; lostClinics: number };
type Data = {
  figures: { mrr: number; arr: number; working: number; averagePerClinic: number; trials: number; trialsConverted: number; conversionPct: number | null; lostInPeriod: number; collectedInPeriod: number };
  months: Month[];
  byPackage: { packageName: string; clinics: number; monthly: number }[];
  renewals: { id: number; clinicName: string; plan: string; expiryDate: string; days: number; value: number; trial: boolean }[];
  renewalWindows: { days: number; clinics: number; value: number }[];
  top: { id: number; clinicName: string; plan: string; paid: number }[];
};

const taka = (n: number) => `৳${Math.round(n).toLocaleString("en-IN")}`;
const monthLabel = (k: string) => new Date(`${k}-01T12:00:00`).toLocaleDateString("en-GB", { month: "short", year: "2-digit" });

function downloadCsv(name: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  const cols = Object.keys(rows[0]);
  const cell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = [cols.join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = name;
  a.click();
}

/** Finance reports for the platform: recurring revenue, collections, renewals, growth and trials. */
export default function ReportsPage() {
  const { data: session } = useSession();
  const router = useRouter();
  const user = session?.user as { userType?: string } | undefined;
  const [months, setMonths] = useState(12);
  const [data, setData] = useState<Data | null>(null);

  const load = useCallback(async () => {
    const r = await fetch(`/api/superadmin/reports?months=${months}`);
    if (r.ok) setData(await r.json());
  }, [months]);
  useEffect(() => {
    if (!user) return;
    if (user.userType !== "superadmin") return router.push("/dashboard");
    load();
  }, [user, router, load]);

  if (!data) return <div className="py-20 text-center text-slate-400">Loading...</div>;
  const f = data.figures;
  const max = Math.max(1, ...data.months.map((m) => Math.max(m.collected, m.invoiced)));
  const card = (label: string, value: string, sub?: string) => (
    <div className="stat-card">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{label}</p>
      <p className="text-xl font-bold text-slate-900 dark:text-slate-100">{value}</p>
      {sub && <p className="text-[11px] text-slate-400">{sub}</p>}
    </div>
  );

  return (
    <div className="w-full space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-600"><BarChart3 size={20} className="text-white" /></div>
          <div>
            <h1 className="page-title">Reports</h1>
            <p className="text-sm text-slate-400">Recurring revenue, collections, renewals and growth</p>
          </div>
        </div>
        <select className="form-input w-auto" value={months} onChange={(e) => setMonths(Number(e.target.value))} aria-label="Period">
          <option value={6}>Last 6 months</option>
          <option value={12}>Last 12 months</option>
          <option value={24}>Last 24 months</option>
        </select>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {card("Monthly recurring revenue", taka(f.mrr), `${taka(f.arr)} a year · ${f.working} clinics working`)}
        {card("Average per clinic", `${taka(f.averagePerClinic)} / month`)}
        {card("Collected in period", taka(f.collectedInPeriod), `${f.lostInPeriod} clinic${f.lostInPeriod === 1 ? "" : "s"} lost in period`)}
        {card("Trials that paid", f.conversionPct === null ? "-" : `${f.conversionPct}%`, `${f.trialsConverted} of ${f.trials} trials`)}
      </div>

      <div className="card space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Month by month</h3>
          <button className="btn-ghost btn-sm" onClick={() => downloadCsv(`platform-months.csv`, data.months)}><Download size={14} /> CSV</button>
        </div>
        <div className="flex h-40 items-end gap-1.5" role="img" aria-label="Collected and invoiced by month">
          {data.months.map((m) => (
            <div key={m.month} className="flex flex-1 flex-col items-center gap-1">
              <div className="flex h-32 w-full items-end justify-center gap-0.5">
                <div className="w-1/2 rounded-t bg-slate-300 dark:bg-slate-700" style={{ height: `${(m.invoiced / max) * 100}%` }} title={`Invoiced ${taka(m.invoiced)}`} />
                <div className="w-1/2 rounded-t bg-emerald-500" style={{ height: `${(m.collected / max) * 100}%` }} title={`Collected ${taka(m.collected)}`} />
              </div>
              <span className="text-[10px] text-slate-500">{monthLabel(m.month)}</span>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-slate-500"><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-slate-300" />invoiced <span className="mx-1 ml-3 inline-block h-2 w-2 rounded-sm bg-emerald-500" />collected</p>
        <table className="w-full text-[13px]">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-slate-400">
              <th className="py-1">Month</th><th className="py-1 text-right">Invoiced</th><th className="py-1 text-right">Collected</th><th className="py-1 text-right">New clinics</th><th className="py-1 text-right">Lost</th>
            </tr>
          </thead>
          <tbody>
            {[...data.months].reverse().map((m) => (
              <tr key={m.month} className="border-t border-slate-100 dark:border-slate-800">
                <td className="py-1">{monthLabel(m.month)}</td>
                <td className="py-1 text-right">{taka(m.invoiced)}</td>
                <td className="py-1 text-right">{taka(m.collected)}</td>
                <td className="py-1 text-right">{m.newClinics}</td>
                <td className={`py-1 text-right ${m.lostClinics ? "text-red-600" : ""}`}>{m.lostClinics}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card space-y-2">
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Recurring revenue by package</h3>
          <table className="w-full text-[13px]">
            <tbody>
              {data.byPackage.map((p) => (
                <tr key={p.packageName} className="border-t border-slate-100 dark:border-slate-800">
                  <td className="py-1">{p.packageName}</td>
                  <td className="py-1 text-right text-slate-500">{p.clinics} clinic{p.clinics === 1 ? "" : "s"}</td>
                  <td className="py-1 text-right">{taka(p.monthly)} / month</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="card space-y-2">
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Clinics that paid the most</h3>
          <table className="w-full text-[13px]">
            <tbody>
              {data.top.map((c) => (
                <tr key={c.id} className="border-t border-slate-100 dark:border-slate-800">
                  <td className="py-1">{c.clinicName}</td>
                  <td className="py-1 text-slate-500">{c.plan}</td>
                  <td className="py-1 text-right">{taka(c.paid)}</td>
                </tr>
              ))}
              {data.top.length === 0 && <tr><td className="py-1 text-slate-400">No payments yet</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Renewals coming up</h3>
          <button className="btn-ghost btn-sm" onClick={() => downloadCsv("renewals.csv", data.renewals.map((r) => ({ clinic: r.clinicName, package: r.plan, ends: r.expiryDate.slice(0, 10), days: r.days, value: r.value, trial: r.trial ? "yes" : "" })))}>
            <Download size={14} /> CSV
          </button>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {data.renewalWindows.map((w) => card(`Next ${w.days} days`, taka(w.value), `${w.clinics} clinic${w.clinics === 1 ? "" : "s"}`))}
        </div>
        <table className="w-full text-[13px]">
          <tbody>
            {data.renewals.map((r) => (
              <tr key={r.id} className="border-t border-slate-100 dark:border-slate-800">
                <td className="py-1"><a href={`/superadmin?open=${r.id}`} className="hover:underline">{r.clinicName}</a>{r.trial && <span className="badge badge-info ml-2">Trial</span>}</td>
                <td className="py-1 text-slate-500">{r.plan}</td>
                <td className="py-1">{new Date(r.expiryDate).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })} <span className="text-slate-400">({r.days} days)</span></td>
                <td className="py-1 text-right">{taka(r.value)}</td>
              </tr>
            ))}
            {data.renewals.length === 0 && <tr><td className="py-1 text-slate-400">Nothing ends in the next 90 days</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
