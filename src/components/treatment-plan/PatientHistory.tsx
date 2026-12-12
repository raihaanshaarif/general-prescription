"use client";
import { useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import { History, X } from "lucide-react";
import type { ToothEvent, UnfinishedTreatment, VisitSummary } from "@/lib/tooth-history";
import { TREATMENT_STATUS_LABEL } from "@/lib/tooth-history";
import { visitTypeBadge, visitTypeLabel } from "@/lib/visit-type";

export function historyDate(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

/** Reminder of work from earlier visits that was never finished */
export function UnfinishedBanner({
  items,
  busyKey,
  onContinue,
  onMarkDone,
  onDiscontinue,
}: {
  items: UnfinishedTreatment[];
  busyKey: string | null;
  onContinue: (item: UnfinishedTreatment) => void;
  onMarkDone: (item: UnfinishedTreatment) => void;
  onDiscontinue: (item: UnfinishedTreatment, reason: string) => void;
}) {
  // The row whose "Not continuing" form is open, and the optional reason typed into it
  const [stopping, setStopping] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  if (items.length === 0) return null;
  return (
    <div className="rounded-lg border border-primary-200 bg-primary-50/70 px-4 py-2.5 text-[13px] text-slate-800 dark:border-primary-500/30 dark:bg-primary-500/10 dark:text-slate-200">
      <p className="font-semibold">
        {items.length} treatment{items.length > 1 ? "s are" : " is"} still unfinished from earlier visits
      </p>
      <ul className="mt-1 divide-y divide-primary-100 dark:divide-primary-500/20">
        {items.map((item) => {
          const key = `${item.appointmentId}|${item.name}|${item.status}`;
          return (
            <li key={key} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5">
              <span className="min-w-0 flex-1">
                <span className="font-medium">{item.name}</span> on tooth {item.teeth.join(", ")}
                <span className="text-slate-500 dark:text-slate-400">
                  {" "}
                  · {TREATMENT_STATUS_LABEL[item.status].toLowerCase()} since {historyDate(item.date)}
                </span>
              </span>
              {stopping === key ? (
                <form
                  className="flex w-full flex-wrap items-center gap-2 sm:w-auto"
                  onSubmit={(e) => {
                    e.preventDefault();
                    onDiscontinue(item, reason.trim());
                    setStopping(null);
                    setReason("");
                  }}
                >
                  <input
                    autoFocus
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    maxLength={200}
                    className="form-input h-8 w-64 text-[12px]"
                    placeholder="Reason (optional)"
                    aria-label="Reason for not continuing (optional)"
                  />
                  <button type="submit" className="btn-primary btn-sm" disabled={busyKey === key}>
                    Mark as discontinued
                  </button>
                  <button type="button" className="btn-secondary btn-sm" onClick={() => setStopping(null)}>
                    Cancel
                  </button>
                </form>
              ) : (
                <>
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    disabled={busyKey === key}
                    onClick={() => {
                      setReason("");
                      setStopping(key);
                    }}
                  >
                    Not continuing
                  </button>
                  <button type="button" className="btn-secondary btn-sm" disabled={busyKey === key} onClick={() => onMarkDone(item)}>
                    {busyKey === key ? "Saving…" : "Mark as done"}
                  </button>
                  <button type="button" className="btn-primary btn-sm" onClick={() => onContinue(item)}>
                    Continue today
                  </button>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const LEGEND: [string, string][] = [
  ["bg-[#2f73c4]", "Completed earlier"],
  ["bg-[#d18612]", "In progress"],
  ["bg-[#6d49c9]", "Planned"],
  ["bg-slate-500", "Earlier finding"],
  ["bg-primary-600", "Today"],
];

export function ChartLegend() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-slate-600 dark:text-slate-400">
      <span className="text-[13px] font-semibold text-slate-900 dark:text-slate-100">Dental chart</span>
      <span>earlier work is drawn on the teeth, from all visits of this patient</span>
      <span className="ml-auto flex flex-wrap gap-x-3 gap-y-1">
        {LEGEND.map(([color, label]) => (
          <span key={label} className="inline-flex items-center gap-1.5">
            <i className={clsx("inline-block h-2.5 w-2.5 rounded-[3px]", color)} aria-hidden />
            {label}
          </span>
        ))}
      </span>
    </div>
  );
}

/** Everything recorded for one tooth, newest first */
export function ToothHistoryPanel({
  tooth,
  events,
  onAddToToday,
  onClose,
}: {
  tooth: string;
  events: ToothEvent[];
  onAddToToday: (() => void) | null;
  onClose: () => void;
}) {
  return (
    <div className="rounded-lg border border-[#bcd5f3] bg-[#f6faff] px-4 py-3 text-[13px] text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <h3 className="text-[14px] font-semibold text-slate-900 dark:text-slate-100">Tooth {tooth} history</h3>
        <span className="badge badge-neutral">
          {events.length} record{events.length > 1 ? "s" : ""}
        </span>
        <span className="flex-1" />
        {onAddToToday && (
          <button type="button" className="btn-secondary btn-sm" onClick={onAddToToday}>
            Add to today&apos;s diagnosis
          </button>
        )}
        <button type="button" className="btn-icon h-7 w-7" aria-label="Close tooth history" onClick={onClose}>
          <X size={14} />
        </button>
      </div>
      <ul className="divide-y divide-[#dde9f7] dark:divide-slate-800">
        {events.map((event, i) => (
          <li key={i} className="grid grid-cols-[92px_1fr_auto] items-center gap-3 py-1.5">
            <span className="font-medium text-slate-600 dark:text-slate-400">{historyDate(event.date)}</span>
            <span className="min-w-0">
              <span className="font-semibold">{event.kind === "diagnosis" ? `Diagnosis: ${event.label}` : event.label}</span>
              <span className="text-slate-500 dark:text-slate-400">
                {event.note ? ` · ${event.note}` : ""}
                {event.doctor ? ` · ${event.doctor}` : ""}
              </span>
            </span>
            {event.kind === "diagnosis" ? (
              <span className="badge badge-neutral">Diagnosis</span>
            ) : (
              <span
                className={clsx(
                  "badge",
                  event.status === "completed"
                    ? "badge-success"
                    : event.status === "in_progress"
                      ? "badge-warning"
                      : event.status === "discontinued"
                        ? "badge-neutral"
                        : "badge-info"
                )}
              >
                {TREATMENT_STATUS_LABEL[event.status || "completed"]}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** What has been marked today; the only part that prints on today's prescription */
export function TodayFindings({
  conditions,
  onRemove,
}: {
  conditions: Record<string, string[]>;
  onRemove: (tooth: number, condition: string) => void;
}) {
  const entries = Object.entries(conditions)
    .flatMap(([tooth, list]) => list.map((condition) => ({ tooth, condition })))
    .sort((a, b) => Number(a.tooth) - Number(b.tooth));
  return (
    <div className="rounded-lg border border-dashed border-primary-300 bg-white px-4 py-3 text-[13px] dark:border-primary-500/40 dark:bg-slate-900">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <h3 className="text-[14px] font-semibold text-slate-900 dark:text-slate-100">Today&apos;s findings</h3>
        <span className="text-slate-500 dark:text-slate-400">only this goes on today&apos;s prescription</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {entries.map(({ tooth, condition }) => (
          <span key={`${tooth}-${condition}`} className="inline-flex items-center gap-1 rounded-full bg-primary-50 py-1 pl-2.5 pr-1.5 text-[12px] font-semibold text-primary-700 dark:bg-primary-500/15 dark:text-primary-300">
            {tooth} · {condition}
            <button
              type="button"
              aria-label={`Remove ${condition} from tooth ${tooth}`}
              className="rounded-full p-0.5 hover:bg-primary-100 dark:hover:bg-primary-500/20"
              onClick={() => onRemove(Number(tooth), condition)}
            >
              <X size={11} />
            </button>
          </span>
        ))}
        <span className="rounded-full border border-dashed border-slate-300 px-2.5 py-1 text-[12px] text-slate-500 dark:border-slate-700 dark:text-slate-400">
          {entries.length ? "Click a tooth, then a condition, to add more" : "Nothing yet. Click a tooth, then a condition below"}
        </span>
      </div>
    </div>
  );
}

function Row({ label, values }: { label: string; values: string[] }) {
  if (values.length === 0) return null;
  return (
    <>
      <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="min-w-0 break-words">{values.join(" · ")}</dd>
    </>
  );
}

export function PreviousVisits({ visits }: { visits: VisitSummary[] }) {
  return (
    <aside className="card no-print p-4 text-[12.5px] text-slate-800 dark:text-slate-200 xl:sticky xl:top-[calc(64px_+_var(--eh,64px))] xl:max-h-[calc(100vh_-_80px_-_var(--eh,64px))] xl:overflow-y-auto">
      <div className="mb-1 flex items-center gap-2">
        <History size={15} className="text-primary-600" aria-hidden />
        <h2 className="text-[14px] font-semibold text-slate-900 dark:text-slate-100">Previous visits</h2>
        <span className="badge badge-neutral">{visits.length}</span>
      </div>
      <ul className="divide-y divide-slate-200 dark:divide-slate-800">
        {visits.map((visit) => {
          const empty =
            visit.complaints.length + visit.diagnosis.length + visit.treatments.length + visit.tests.length + visit.medicines.length === 0;
          return (
            <li key={visit.appointmentId} className="py-3">
              <div className="flex items-center gap-2">
                <span className="text-[13.5px] font-semibold text-slate-900 dark:text-slate-100">{historyDate(visit.date)}</span>
                <span className={visitTypeBadge(visit.visitType)}>{visitTypeLabel(visit.visitType)}</span>
                <span className="flex-1" />
                <Link href={`/dashboard/appointments/${visit.appointmentId}`} target="_blank" className="btn-secondary btn-sm">
                  Open
                </Link>
              </div>
              {empty ? (
                <p className="mt-1.5 text-slate-500 dark:text-slate-400">Nothing was recorded at this visit.</p>
              ) : (
                <dl className="mt-1.5 grid grid-cols-[70px_1fr] gap-x-2 gap-y-0.5">
                  <Row label="Complaint" values={visit.complaints} />
                  <Row label="Diagnosis" values={visit.diagnosis} />
                  <Row label="Treatment" values={visit.treatments} />
                  <Row label="Tests" values={visit.tests} />
                  <Row label="Medicines" values={visit.medicines} />
                </dl>
              )}
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
