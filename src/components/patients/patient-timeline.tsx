"use client";

import { useState } from "react";
import Link from "next/link";
import { Banknote, CalendarCheck, FlaskConical, Receipt, Scissors, Stethoscope } from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";
import type { TimelineEvent } from "@/lib/patient-timeline";

const FILTERS: { key: "all" | TimelineEvent["kind"]; label: string }[] = [
  { key: "all", label: "Everything" },
  { key: "visit", label: "Visits" },
  { key: "bill", label: "Bills" },
  { key: "payment", label: "Payments" },
];
const PAGE = 30;

const METHOD: Record<string, string> = { MobileBanking: "Mobile Banking", Check: "Cheque" };
const APPT_BADGE: Record<string, string> = {
  Pending: "badge badge-pending",
  Confirmed: "badge badge-confirmed",
  InProgress: "badge badge-info",
  Completed: "badge badge-completed",
  Cancelled: "badge badge-cancelled",
};
const BILL_BADGE: Record<string, string> = {
  open: "badge badge-warning",
  partial: "badge badge-warning",
  settled: "badge badge-completed",
  "written-off": "badge badge-neutral",
  abandoned: "badge badge-neutral",
};

const time = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true });
const dayOf = (iso: string) => formatDate(iso);

/** One list of everything that happened to the patient, newest first, grouped by day. */
export function PatientTimeline({ events }: { events: TimelineEvent[] }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("all");
  const [limit, setLimit] = useState(PAGE);

  const shown = events.filter((e) => filter === "all" || e.kind === filter || (filter === "payment" && e.kind === "adjustment"));
  const visible = shown.slice(0, limit);
  const counts = {
    visit: events.filter((e) => e.kind === "visit").length,
    bill: events.filter((e) => e.kind === "bill").length,
    payment: events.filter((e) => e.kind === "payment").length,
  };

  // Group by day while keeping order
  const groups: { day: string; items: TimelineEvent[] }[] = [];
  for (const e of visible) {
    const day = dayOf(e.at);
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.items.push(e);
    else groups.push({ day, items: [e] });
  }

  return (
    <div className="card p-0">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3 dark:border-slate-800">
        <h3 className="font-semibold text-slate-800 dark:text-slate-200">History</h3>
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => {
                setFilter(f.key);
                setLimit(PAGE);
              }}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                filter === f.key
                  ? "border-primary-600 bg-primary-600 text-white"
                  : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              {f.label}
              {f.key !== "all" && <span className="ml-1 opacity-70">{counts[f.key as keyof typeof counts]}</span>}
            </button>
          ))}
        </div>
      </div>

      {groups.length === 0 ? (
        <p className="py-10 text-center text-sm text-slate-400">Nothing here yet</p>
      ) : (
        <ol className="divide-y divide-slate-100 dark:divide-slate-800">
          {groups.map((g) => (
            <li key={g.day} className="flex gap-4 px-5 py-3">
              <div className="w-24 shrink-0 pt-1 text-xs font-semibold text-slate-500 dark:text-slate-400">{g.day}</div>
              <ul className="flex-1 space-y-2">
                {g.items.map((e) => (
                  <li key={`${e.kind}-${e.id}`}>
                    <Row e={e} />
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
      {shown.length > limit && (
        <div className="border-t border-slate-100 px-5 py-3 text-center dark:border-slate-800">
          <button type="button" className="btn-secondary btn-sm" onClick={() => setLimit(limit + PAGE)}>
            Show older ({shown.length - limit} more)
          </button>
        </div>
      )}
    </div>
  );
}

function Row({ e }: { e: TimelineEvent }) {
  if (e.kind === "visit") {
    return (
      <div className="flex items-start gap-3">
        <Stethoscope size={16} className="mt-0.5 shrink-0 text-primary-600" aria-hidden />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <Link href={`/dashboard/appointments/${e.id}`} className="font-medium text-slate-900 hover:underline dark:text-slate-100">
              Visit with {e.doctorName}
            </Link>
            <span className="text-xs text-slate-400">{time(e.at)}</span>
            {e.serial != null && <span className="badge badge-neutral font-mono">SL {e.serial}</span>}
            <span className="badge badge-neutral">{e.visitType}</span>
            <span className={APPT_BADGE[e.status] ?? "badge badge-neutral"}>{e.status === "InProgress" ? "With doctor" : e.status}</span>
            {e.chamberName && <span className="text-xs text-slate-400">{e.chamberName}</span>}
          </div>
          {(e.complaints.length > 0 || e.diagnosis.length > 0) && (
            <p className="mt-0.5 text-[12.5px] text-slate-600 dark:text-slate-300">
              {e.complaints.length > 0 && <>C/C: {e.complaints.join(", ")}</>}
              {e.complaints.length > 0 && e.diagnosis.length > 0 && " • "}
              {e.diagnosis.length > 0 && <>Dx: {e.diagnosis.join(", ")}</>}
            </p>
          )}
          {e.nextVisit && (
            <p className="mt-0.5 flex items-center gap-1 text-[12px] text-slate-500">
              <CalendarCheck size={12} aria-hidden /> Next visit {formatDate(e.nextVisit)}
            </p>
          )}
        </div>
      </div>
    );
  }
  if (e.kind === "bill") {
    return (
      <div className="flex items-start gap-3">
        <Receipt size={16} className="mt-0.5 shrink-0 text-amber-600" aria-hidden />
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <span className="font-medium text-slate-900 dark:text-slate-100">Bill {formatCurrency(e.amount)}</span>
          <span className="text-slate-600 dark:text-slate-300">{e.title}</span>
          <span className="font-mono text-xs text-slate-400">{e.billNumber}</span>
          <span className={BILL_BADGE[e.status] ?? "badge badge-neutral"}>{e.status}</span>
          {e.due > 0 && <span className="text-xs text-red-600">due {formatCurrency(e.due)}</span>}
          {e.appointmentId && (
            <Link href={`/dashboard/appointments/${e.appointmentId}`} className="text-xs text-primary-700 hover:underline dark:text-primary-300">
              open visit
            </Link>
          )}
        </div>
      </div>
    );
  }
  if (e.kind === "payment") {
    return (
      <div className="flex items-start gap-3">
        <Banknote size={16} className={`mt-0.5 shrink-0 ${e.reversed ? "text-slate-400" : "text-emerald-600"}`} aria-hidden />
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <span className={`font-medium ${e.reversed ? "text-slate-400 line-through" : "text-emerald-700 dark:text-emerald-300"}`}>
            Paid {formatCurrency(e.amount)}
          </span>
          <span className="text-slate-600 dark:text-slate-300">{METHOD[e.method] ?? e.method}</span>
          <span className="text-xs text-slate-400">{time(e.at)}</span>
          <span className="font-mono text-xs text-slate-400">{e.receiptNumber} for {e.billNumber}</span>
          {e.reversed && <span className="badge badge-danger">Reversed{e.reason ? `: ${e.reason}` : ""}</span>}
          <Link href={`/dashboard/billing/receipt/${e.id}`} className="text-xs text-primary-700 hover:underline dark:text-primary-300">
            receipt
          </Link>
        </div>
      </div>
    );
  }
  return (
    <div className="flex items-start gap-3">
      <Scissors size={16} className="mt-0.5 shrink-0 text-slate-500" aria-hidden />
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        <span className="font-medium capitalize text-slate-900 dark:text-slate-100">
          {e.type} {formatCurrency(e.amount)}
        </span>
        <span className="text-slate-600 dark:text-slate-300">{e.reason}</span>
        <span className="font-mono text-xs text-slate-400">{e.number} on {e.billNumber}</span>
      </div>
    </div>
  );
}
