"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Armchair, CalendarPlus, Check, MonitorPlay, Phone, RefreshCw, Search, UserCheck, Wallet, X } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { visitTypeBadge, visitTypeLabel } from "@/lib/visit-type";

export interface TodayRow {
  id: number;
  serial: number | null;
  datetime: string;
  patientId: number;
  patientNo: number;
  patientName: string;
  patientPhone: string;
  patientDue: number;
  doctorId: number;
  doctorName: string;
  visitType: string;
  status: string;
  collectedToday: number;
  visitDue: number;
}

const STATUS: Record<string, { label: string; badge: string }> = {
  Pending: { label: "Booked", badge: "badge badge-pending" },
  Confirmed: { label: "Arrived", badge: "badge badge-confirmed" },
  InProgress: { label: "With doctor", badge: "badge badge-info" },
  Completed: { label: "Done", badge: "badge badge-completed" },
  Cancelled: { label: "Cancelled", badge: "badge badge-cancelled" },
};
const ORDER = ["Pending", "Confirmed", "InProgress", "Completed", "Cancelled"];

const time = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true });

/**
 * The reception desk's screen for the day: who is booked, who has arrived, who
 * is with the doctor, who is done, and what each visit paid today. One click
 * moves a patient to the next step; the list refreshes itself every minute.
 */
export function TodayClient({
  rows,
  dateLabel,
  showMoney,
  canOpenPrescription,
}: {
  rows: TodayRow[];
  dateLabel: string;
  showMoney: boolean;
  canOpenPrescription: boolean;
}) {
  const router = useRouter();
  const [doctor, setDoctor] = useState<number | "all">("all");
  const [stage, setStage] = useState<"all" | "active" | "done">("active");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const t = setInterval(() => router.refresh(), 60_000);
    return () => clearInterval(t);
  }, [router]);

  const doctors = Array.from(new Map(rows.map((r) => [r.doctorId, r.doctorName])).entries());
  const count = (s: string) => rows.filter((r) => r.status === s).length;
  const collected = rows.reduce((s, r) => s + r.collectedToday, 0);

  const shown = rows
    .filter((r) => doctor === "all" || r.doctorId === doctor)
    .filter((r) => (stage === "all" ? true : stage === "active" ? r.status !== "Completed" && r.status !== "Cancelled" : r.status === "Completed" || r.status === "Cancelled"))
    .filter((r) => {
      const needle = q.trim().toLowerCase();
      if (!needle) return true;
      return r.patientName.toLowerCase().includes(needle) || r.patientPhone.includes(needle) || String(r.patientNo) === needle.replace(/^pidn-/, "") || String(r.serial) === needle;
    })
    .sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || (a.serial ?? 999) - (b.serial ?? 999) || a.datetime.localeCompare(b.datetime));

  const setStatus = async (row: TodayRow, status: string) => {
    if (status === "Cancelled" && !window.confirm(`Cancel ${row.patientName}'s appointment?`)) return;
    setBusy(row.id);
    setError("");
    const res = await fetch(`/api/appointments/${row.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    setBusy(null);
    if (!res.ok) {
      setError((await res.json().catch(() => null))?.error || "Could not change the status");
      return;
    }
    router.refresh();
  };

  const actions = (r: TodayRow) => {
    const closed = r.status === "Completed" || r.status === "Cancelled";
    return (
    <div className="inline-flex justify-end gap-1">
      {r.status === "Pending" && (
        <button type="button" className="btn-secondary btn-sm" disabled={busy === r.id} onClick={() => setStatus(r, "Confirmed")}>
          <UserCheck size={13} /> Arrived
        </button>
      )}
      {(r.status === "Pending" || r.status === "Confirmed") && (
        <button type="button" className="btn-primary btn-sm" disabled={busy === r.id} onClick={() => setStatus(r, "InProgress")}>
          <Armchair size={13} /> With doctor
        </button>
      )}
      {r.status === "InProgress" && (
        <button type="button" className="btn-success btn-sm" disabled={busy === r.id} onClick={() => setStatus(r, "Completed")}>
          <Check size={13} /> Done
        </button>
      )}
      {canOpenPrescription && !closed && (
        <Link href={`/dashboard/appointments/${r.id}?view=prescription`} className="btn-secondary btn-sm">
          Open
        </Link>
      )}
      {showMoney && (r.visitDue > 0 || r.status === "Completed") && (
        <Link href={`/dashboard/appointments/${r.id}`} className="btn-secondary btn-sm" title="Collect payment for this visit">
          <Wallet size={13} /> Collect
        </Link>
      )}
      {!closed && (
        <button type="button" className="btn-ghost btn-icon btn-sm text-red-600" aria-label="Cancel appointment" disabled={busy === r.id} onClick={() => setStatus(r, "Cancelled")}>
          <X size={14} />
        </button>
      )}
      {r.status === "Completed" && !canOpenPrescription && (
        <Link href={`/dashboard/appointments/${r.id}`} className="btn-ghost btn-sm">View</Link>
      )}
    </div>
    );
  };

  const stat = (label: string, value: string | number, tone = "text-slate-900 dark:text-slate-100") => (
    <div className="stat-card">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">{label}</p>
      <p className={`text-xl font-bold ${tone}`}>{value}</p>
    </div>
  );

  const empty =
    rows.length === 0 ? (
      <div className="flex flex-col items-center gap-3 text-center">
        <p className="text-[14px] font-semibold text-slate-700 dark:text-slate-200">No appointments today</p>
        <Link href="/dashboard/appointments/add" className="btn-secondary btn-sm">
          <CalendarPlus size={14} /> Book appointment
        </Link>
      </div>
    ) : (
      <p className="text-center text-slate-500 dark:text-slate-400">Nobody matches</p>
    );

  return (
    <div className="space-y-4">
      <div className="page-header flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="page-title">Today&apos;s Appointments</h1>
          <p className="page-subtitle">{dateLabel} • {rows.length} booked</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href="/queue-display" target="_blank" rel="noopener" className="btn-secondary btn-sm" title="Open the waiting-room screen in a new tab, for a TV">
            <MonitorPlay size={14} /> Waiting-room screen
          </a>
          <button type="button" className="btn-secondary btn-sm" onClick={() => router.refresh()}>
            <RefreshCw size={14} /> Refresh
          </button>
          <Link href="/dashboard/appointments/add" className="btn-primary btn-sm">
            <CalendarPlus size={14} /> Book
          </Link>
        </div>
      </div>

      <div className={`grid grid-cols-2 gap-3 ${showMoney ? "lg:grid-cols-5" : "lg:grid-cols-4"}`}>
        {stat("Waiting", count("Pending") + count("Confirmed"), count("Pending") + count("Confirmed") > 0 ? "text-amber-700 dark:text-amber-300" : "text-slate-900 dark:text-slate-50")}
        {stat("With doctor", count("InProgress"), "text-primary-700 dark:text-primary-300")}
        {stat("Done", count("Completed"), "text-emerald-700 dark:text-emerald-300")}
        {stat("Cancelled", count("Cancelled"), "text-slate-500")}
        {showMoney && <div className="col-span-2 grid lg:col-span-1">{stat("Collected today", formatCurrency(collected), "text-slate-900 dark:text-slate-50")}</div>}
      </div>

      <div className="card flex flex-wrap items-center gap-3">
        <div className="relative min-w-[14rem] flex-1">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Name, phone, PIDN or serial"
            className="form-input pl-9"
            aria-label="Find a patient in today's list"
          />
        </div>
        {doctors.length > 1 && (
          <select className="form-input w-auto" value={doctor} onChange={(e) => setDoctor(e.target.value === "all" ? "all" : Number(e.target.value))} aria-label="Doctor">
            <option value="all">All doctors</option>
            {doctors.map(([id, name]) => (
              <option key={id} value={id}>{name}</option>
            ))}
          </select>
        )}
        <div className="flex gap-1.5">
          {([
            ["active", "In the clinic"],
            ["done", "Done"],
            ["all", "All"],
          ] as const).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setStage(k)}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                stage === k ? "border-primary-600 bg-primary-600 text-white" : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}

      <ul className="space-y-2 sm:hidden">
        {shown.length === 0 && (
          <li className="card py-10">{empty}</li>
        )}
        {shown.map((r) => {
          const s = STATUS[r.status] ?? { label: r.status, badge: "badge badge-neutral" };
          const closed = r.status === "Completed" || r.status === "Cancelled";
          return (
            <li key={r.id} className={`card space-y-2 p-3 ${closed ? "opacity-70" : ""}`}>
              <div className="flex items-start gap-3">
                <span className="font-mono text-lg font-bold text-slate-800 dark:text-slate-100">{r.serial ?? "-"}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <Link href={`/dashboard/patients/${r.patientId}`} className="font-medium text-slate-900 hover:underline dark:text-slate-100">
                      {r.patientName}
                    </Link>
                    <span className={`${s.badge} whitespace-nowrap`}>{s.label}</span>
                  </div>
                  <p className="mt-0.5 text-[12px] text-slate-500">
                    {time(r.datetime)} • PIDN-{r.patientNo} • {visitTypeLabel(r.visitType)}
                    {doctors.length > 1 && ` • ${r.doctorName}`}
                  </p>
                  {r.patientPhone && (
                    <a href={`tel:${r.patientPhone}`} className="mt-0.5 inline-flex items-center gap-1 text-[12px] text-slate-500 hover:text-primary-700">
                      <Phone size={11} aria-hidden /> {r.patientPhone}
                    </a>
                  )}
                  {(r.patientDue > 0 || (showMoney && (r.collectedToday > 0 || r.visitDue > 0))) && (
                    <p className="mt-1 flex flex-wrap gap-2 text-[12px]">
                      {showMoney && r.collectedToday > 0 && <span className="text-slate-900 dark:text-slate-50">Paid {formatCurrency(r.collectedToday)}</span>}
                      {showMoney && r.visitDue > 0 && <span className="text-red-500">Visit due {formatCurrency(r.visitDue)}</span>}
                      {r.patientDue > 0 && <span className="badge badge-danger">Due {formatCurrency(r.patientDue)}</span>}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex justify-end">{actions(r)}</div>
            </li>
          );
        })}
      </ul>

      <div className="card hidden p-0 sm:block">
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th className="w-14">SL</th>
                <th>Time</th>
                <th>Patient</th>
                {doctors.length > 1 && <th>Doctor</th>}
                <th>Status</th>
                {showMoney && <th className="text-right">Collected today</th>}
                <th className="text-right">Next step</th>
              </tr>
            </thead>
            <tbody>
              {shown.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-12">
                    {empty}
                  </td>
                </tr>
              )}
              {shown.map((r) => {
                const s = STATUS[r.status] ?? { label: r.status, badge: "badge badge-neutral" };
                const closed = r.status === "Completed" || r.status === "Cancelled";
                return (
                  <tr key={r.id} className={closed ? "opacity-70" : ""}>
                    <td className="font-mono text-base font-bold text-slate-800 dark:text-slate-100">{r.serial ?? "-"}</td>
                    <td className="whitespace-nowrap text-slate-600 dark:text-slate-300">{time(r.datetime)}</td>
                    <td>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <Link href={`/dashboard/patients/${r.patientId}`} className="font-medium text-slate-900 hover:underline dark:text-slate-100">
                          {r.patientName}
                        </Link>
                        <span className="font-mono text-[11px] font-medium tabular-nums text-slate-600 dark:text-slate-400">PIDN-{r.patientNo}</span>
                        <span className={visitTypeBadge(r.visitType)}>{visitTypeLabel(r.visitType)}</span>
                        {r.patientDue > 0 && (
                          <span className="badge badge-danger whitespace-nowrap" title="Total unpaid amount of this patient">
                            Due {formatCurrency(r.patientDue)}
                          </span>
                        )}
                      </div>
                      {r.patientPhone && (
                        <a href={`tel:${r.patientPhone}`} className="mt-0.5 inline-flex items-center gap-1 text-[12px] text-slate-500 hover:text-primary-700">
                          <Phone size={11} aria-hidden /> {r.patientPhone}
                        </a>
                      )}
                    </td>
                    {doctors.length > 1 && <td className="text-slate-600 dark:text-slate-300">{r.doctorName}</td>}
                    <td>
                      <span className={`${s.badge} whitespace-nowrap`}>{s.label}</span>
                    </td>
                    {showMoney && (
                      <td className="text-right">
                        <span className={r.collectedToday > 0 ? "font-medium text-slate-900 dark:text-slate-50" : "text-slate-400"}>
                          {formatCurrency(r.collectedToday)}
                        </span>
                        {r.visitDue > 0 && <span className="block text-[11px] text-red-500">visit due {formatCurrency(r.visitDue)}</span>}
                      </td>
                    )}
                    <td className="whitespace-nowrap text-right">
                      {actions(r)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
