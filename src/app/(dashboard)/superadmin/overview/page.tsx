"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { LayoutDashboard } from "lucide-react";

type Row = { id: number; clinicName: string; plan: string; [k: string]: unknown };
type Data = {
  figures: Record<string, number>;
  act: { expiring: Row[]; grace: Row[]; locked: Row[]; overdue: Row[]; nearLimits: Row[]; quiet: Row[] };
  system: { databaseMb: number; patients: number; appointments: number; activeLogins: number };
};

const taka = (n: number) => `৳${Math.round(n).toLocaleString("en-IN")}`;
const day = (v: unknown) => (v ? new Date(v as string).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "never");

/** The platform at a glance: clinics, money, and what needs someone to act. */
export default function OverviewPage() {
  const { data: session } = useSession();
  const router = useRouter();
  const user = session?.user as { userType?: string } | undefined;
  const [data, setData] = useState<Data | null>(null);

  useEffect(() => {
    if (!user) return;
    if (user.userType !== "superadmin") return router.push("/dashboard");
    fetch("/api/superadmin/overview").then(async (r) => r.ok && setData(await r.json()));
  }, [user, router]);

  if (!data) return <div className="py-20 text-center text-slate-400">Loading...</div>;
  const f = data.figures;
  const card = (label: string, value: string | number, tone = "text-slate-900 dark:text-slate-100", sub?: string) => (
    <div className="stat-card flex-col justify-start gap-0">
      <p className="stat-label">{label}</p>
      <p className={`stat-value whitespace-nowrap ${tone}`}>{value}</p>
      {sub && <p className="mt-0.5 text-[12px] text-slate-500 dark:text-slate-400">{sub}</p>}
    </div>
  );
  const list = (title: string, rows: Row[], detail: (r: Row) => React.ReactNode, empty: string, tone = "") => (
    <div className="card space-y-2">
      <h3 className={`text-sm font-semibold ${tone || "text-slate-700 dark:text-slate-200"}`}>
        {title} {rows.length > 0 && <span className="text-slate-400">({rows.length})</span>}
      </h3>
      {rows.length === 0 ? (
        <p className="text-sm text-slate-400">{empty}</p>
      ) : (
        <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
          {rows.slice(0, 8).map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-2 py-1.5">
              <a href={`/superadmin?open=${r.id}`} className="truncate hover:underline">{r.clinicName}</a>
              <span className="shrink-0 text-[12px] text-slate-500">{detail(r)}</span>
            </li>
          ))}
          {rows.length > 8 && <li className="py-1.5 text-[12px] text-slate-400">and {rows.length - 8} more</li>}
        </ul>
      )}
    </div>
  );

  return (
    <div className="w-full space-y-5">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-600">
          <LayoutDashboard size={20} className="text-white" />
        </div>
        <div>
          <h1 className="page-title">Dashboard</h1>
          <p className="page-subtitle mt-0">The platform at a glance</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {card("Clinics working", f.working, undefined, `${f.clinics} in all · ${f.newThisMonth} new this month`)}
        {card("On trial", f.trials)}
        {card("Ending in 30 days", f.expiring30, f.expiring30 ? "text-amber-700 dark:text-amber-300" : undefined)}
        {card("Grace / locked / suspended", `${f.grace} / ${f.locked} / ${f.suspended}`, f.grace + f.locked ? "text-red-600 dark:text-red-300" : undefined)}
        {f.mrr !== undefined && (
          <>
            {card("Monthly recurring revenue", taka(f.mrr), "text-emerald-700 dark:text-emerald-300", `${taka(f.arr)} a year`)}
            {card("Collected this month", taka(f.collectedThisMonth), undefined, `${taka(f.invoicedThisMonth)} invoiced`)}
            {card("Owed by clinics", taka(f.owed), f.owed ? "text-amber-700 dark:text-amber-300" : undefined)}
            {card("Overdue", taka(f.overdue), f.overdue ? "text-red-600 dark:text-red-300" : undefined)}
          </>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {list("Ending in the next 30 days", data.act.expiring, (r) => `${r.trial ? "trial · " : ""}${day(r.expiryDate)}`, "None")}
        {list("In grace: renew or they lock", data.act.grace, (r) => `locks ${day(r.graceEnds)}`, "None", "text-amber-700 dark:text-amber-300")}
        {list("Locked (expired)", data.act.locked, (r) => `ended ${day(r.expiryDate)}`, "None", "text-red-600 dark:text-red-300")}
        {data.figures.mrr !== undefined && list("Overdue payments", data.act.overdue, (r) => taka(r.overdue as number), "Nobody is late", "text-red-600 dark:text-red-300")}
        {list("At or near their limits", data.act.nearLimits, (r) => (r.near as string[]).join(", "), "None: room to grow")}
        {list("No sign-in for 14 days", data.act.quiet, (r) => `last ${day(r.lastLogin)}`, "Every clinic is active")}
      </div>

      <div className="card flex flex-wrap gap-6 text-sm text-slate-600 dark:text-slate-300">
        <span>Database: <strong>{data.system.databaseMb} MB</strong></span>
        <span>Patients: <strong>{data.system.patients.toLocaleString("en-IN")}</strong></span>
        <span>Appointments: <strong>{data.system.appointments.toLocaleString("en-IN")}</strong></span>
        <span>Active clinic logins: <strong>{data.system.activeLogins}</strong></span>
      </div>
    </div>
  );
}
