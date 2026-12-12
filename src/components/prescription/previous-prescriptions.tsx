"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import { AlertTriangle, Check, ChevronDown, History, Plus, Printer, X } from "lucide-react";
import type { Medicine, SuggestionItem } from "@/lib/types";
import type { PreviousPrescription } from "@/lib/previous-prescriptions";
import { isTapered } from "@/lib/medicine-taper";
import { visitTypeBadge, visitTypeLabel } from "@/lib/visit-type";

const day = (date: string) =>
  new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

const medicineLine = (m: Medicine) =>
  [m.dose, m.duration, m.meal, isTapered(m) ? "tapering dose" : "", m.others_instruction].filter(Boolean).join(" · ");

interface Props {
  prescriptions: PreviousPrescription[];
  /** Today's medicines and advice, to show what is already on the prescription */
  currentMedicines: Medicine[];
  currentAdvice: SuggestionItem[];
  alerts: string[];
  onAddMedicines: (items: Medicine[]) => void;
  onAddAdvice: (items: SuggestionItem[]) => void;
  onClose: () => void;
}

export function PreviousPrescriptions({
  prescriptions,
  currentMedicines,
  currentAdvice,
  alerts,
  onAddMedicines,
  onAddAdvice,
  onClose,
}: Props) {
  const [open, setOpen] = useState<number | null>(prescriptions[0]?.appointmentId ?? null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const hasMedicine = (m: Medicine) => currentMedicines.some((x) => JSON.stringify(x) === JSON.stringify(m));
  const hasName = (name: string) => currentMedicines.some((x) => x.name === name);
  const hasAdvice = (s: SuggestionItem) => currentAdvice.some((x) => x.name === s.name && x.type === s.type);

  // Every medicine the patient has had: newest version of each, with how often it was given
  const everGiven = new Map<string, { medicine: Medicine; times: number }>();
  for (const rx of prescriptions) {
    for (const m of rx.medicines) {
      const entry = everGiven.get(m.name);
      if (entry) entry.times++;
      else everGiven.set(m.name, { medicine: m, times: 1 });
    }
  }

  return (
    <div className="no-print fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label="Previous prescriptions">
      <button type="button" aria-label="Close" className="absolute inset-0 cursor-default bg-slate-900/20" onClick={onClose} />
      <aside className="absolute bottom-0 right-0 top-[56px] flex w-full max-w-[480px] flex-col border-l border-slate-200 bg-white text-[13px] text-slate-800 shadow-popover dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
        <header className="flex items-center gap-2 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <History size={16} className="text-primary-600" aria-hidden />
          <h2 className="text-[15px] font-semibold text-slate-900 dark:text-slate-100">Previous prescriptions</h2>
          <span className="badge badge-neutral">{prescriptions.length}</span>
          <span className="flex-1" />
          <button type="button" className="btn-icon h-8 w-8" aria-label="Close previous prescriptions" onClick={onClose}>
            <X size={16} />
          </button>
        </header>

        <div className="flex-1 space-y-2.5 overflow-y-auto px-5 py-4">
          {alerts.length > 0 && (
            <p className="flex items-start gap-1.5 rounded-md bg-red-50 px-3 py-2 text-[12px] font-semibold text-red-700 dark:bg-red-500/15 dark:text-red-300">
              <AlertTriangle size={13} className="mt-0.5 shrink-0" aria-hidden />
              <span>On record: {alerts.join(", ")}</span>
            </p>
          )}

          {prescriptions.map((rx) => {
            const expanded = open === rx.appointmentId;
            const newMedicines = rx.medicines.filter((m) => !hasMedicine(m));
            const newAdvice = rx.advice.filter((s) => !hasAdvice(s));
            return (
              <section
                key={rx.appointmentId}
                className={clsx(
                  "rounded-lg border",
                  expanded ? "border-primary-300 bg-primary-50/30 dark:border-primary-500/40 dark:bg-primary-500/5" : "border-slate-200 dark:border-slate-800"
                )}
              >
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setOpen(expanded ? null : rx.appointmentId)}
                  className="flex w-full flex-wrap items-center gap-x-2 gap-y-1 px-3.5 py-2.5 text-left"
                >
                  <span className="text-[14px] font-semibold text-slate-900 dark:text-slate-100">{day(rx.date)}</span>
                  <span className={visitTypeBadge(rx.visitType)}>{visitTypeLabel(rx.visitType)}</span>
                  <span className="truncate text-[12px] text-slate-500 dark:text-slate-400">{rx.doctor}</span>
                  <span className="flex-1" />
                  <ChevronDown size={15} aria-hidden className={clsx("text-slate-500 transition-transform", expanded && "rotate-180")} />
                  {!expanded && (
                    <span className="w-full text-[12px] text-slate-600 dark:text-slate-400">
                      {rx.medicines.length === 0
                        ? "No medicines"
                        : `${rx.medicines.length} medicine${rx.medicines.length > 1 ? "s" : ""} · ${rx.medicines.map((m) => m.name).join(", ")}`}
                    </span>
                  )}
                </button>

                {expanded && (
                  <div className="px-3.5 pb-3.5">
                    {(rx.complaints.length > 0 || rx.diagnosis.length > 0) && (
                      <p className="text-[12px] text-slate-600 dark:text-slate-400">
                        {rx.complaints.length > 0 && (
                          <>
                            <b>Complaint:</b> {rx.complaints.join(", ")}
                          </>
                        )}
                        {rx.complaints.length > 0 && rx.diagnosis.length > 0 && " · "}
                        {rx.diagnosis.length > 0 && (
                          <>
                            <b>Diagnosis:</b> {rx.diagnosis.join(", ")}
                          </>
                        )}
                      </p>
                    )}

                    <h3 className="mt-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Medicines</h3>
                    {rx.medicines.length === 0 ? (
                      <p className="py-1.5 text-[12px] text-slate-500">No medicines were prescribed at this visit.</p>
                    ) : (
                      <ul className="divide-y divide-slate-200/70 dark:divide-slate-800">
                        {rx.medicines.map((m, i) => (
                          <li key={i} className="flex items-center gap-2 py-1.5">
                            <div className="min-w-0 flex-1">
                              <p className="font-semibold text-slate-900 dark:text-slate-100">{m.name}</p>
                              <p className="text-[12px] text-slate-500 dark:text-slate-400">{medicineLine(m) || "No dose recorded"}</p>
                            </div>
                            {hasMedicine(m) ? (
                              <span className="inline-flex items-center gap-1 whitespace-nowrap text-[12px] font-semibold text-emerald-700 dark:text-emerald-400">
                                <Check size={13} aria-hidden /> Added
                              </span>
                            ) : (
                              <button type="button" className="btn-secondary btn-sm whitespace-nowrap" onClick={() => onAddMedicines([m])}>
                                <Plus size={12} aria-hidden /> Add
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}

                    {rx.advice.length > 0 && (
                      <>
                        <h3 className="mt-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Advice</h3>
                        <p className="py-1 text-[12px] text-slate-700 dark:text-slate-300">{rx.advice.map((s) => s.name).join(" · ")}</p>
                      </>
                    )}

                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {rx.medicines.length > 0 && (
                        <button type="button" className="btn-primary btn-sm" disabled={newMedicines.length === 0} onClick={() => onAddMedicines(newMedicines)}>
                          {newMedicines.length === 0
                            ? "All medicines added"
                            : newMedicines.length === rx.medicines.length
                              ? `Load all ${rx.medicines.length} medicine${rx.medicines.length > 1 ? "s" : ""}`
                              : `Load the other ${newMedicines.length}`}
                        </button>
                      )}
                      {rx.advice.length > 0 && (
                        <button type="button" className="btn-secondary btn-sm" disabled={newAdvice.length === 0} onClick={() => onAddAdvice(newAdvice)}>
                          {newAdvice.length === 0 ? "Advice added" : "Load advice too"}
                        </button>
                      )}
                      <Link
                        href={`/dashboard/appointments/${rx.appointmentId}?view=prescription`}
                        target="_blank"
                        className="btn-secondary btn-sm ml-auto"
                      >
                        <Printer size={12} aria-hidden /> View / Print
                      </Link>
                    </div>
                  </div>
                )}
              </section>
            );
          })}

          {everGiven.size > 0 && (
            <div className="border-t border-dashed border-slate-300 pt-3 dark:border-slate-700">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                All medicines this patient has had
              </h3>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {[...everGiven.values()].map(({ medicine, times }) =>
                  hasName(medicine.name) ? (
                    <span key={medicine.name} className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[12px] font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                      <Check size={11} aria-hidden /> {medicine.name}
                    </span>
                  ) : (
                    <button
                      key={medicine.name}
                      type="button"
                      title={medicineLine(medicine)}
                      onClick={() => onAddMedicines([medicine])}
                      className="rounded-full border border-dashed border-slate-300 px-2.5 py-1 text-[12px] text-slate-800 hover:border-primary-500 hover:bg-primary-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-primary-500/10"
                    >
                      + {medicine.name} · {times}×
                    </button>
                  )
                )}
              </div>
            </div>
          )}

          <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
            Loaded items are added to today&apos;s prescription, where you can edit or remove them. Old prescriptions are never changed.
          </p>
        </div>
      </aside>
    </div>
  );
}
