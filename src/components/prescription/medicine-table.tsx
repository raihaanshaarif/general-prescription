"use client";

import { useRef, useState } from "react";
import clsx from "clsx";
import { ArrowDown, ArrowUp, GripVertical, Pencil, Plus, X } from "lucide-react";
import { useToast } from "@/components/toast";
import type { Medicine } from "@/lib/types";
import { DEFAULT_RX_LANGUAGE, defaultMeal, durationOrder, toBanglaDigits, type RxLanguage } from "@/lib/rx-language";
import { MedicineSearch } from "./medicine-search";
import { isTapered, taperSteps, type TaperStep } from "@/lib/medicine-taper";
import { childDose, childDoseText } from "@/lib/child-dose";
import { weightKg } from "@/lib/rx-safety";

export const EMPTY_MEDICINE: Medicine = {
  name: "",
  dosage_type: "",
  dose: "",
  duration: "",
  meal: defaultMeal(DEFAULT_RX_LANGUAGE),
  others_instruction: "",
};

/** Dose patterns like 1+0+1 first, since those are picked most. */
function quickDoses(options: string[]): string[] {
  const pattern = options.filter((o) => o.includes("+"));
  return (pattern.length > 0 ? pattern : options).slice(0, 4);
}

// The courses a GP writes most: 5, 7, 10 and 14 days, a month, and "continue"
const COMMON_DAYS = [5, 7, 10, 14, 30, 100000];
function quickDurations(options: string[]): string[] {
  const picked = COMMON_DAYS.map((d) => options.find((o) => durationOrder(o) === d)).filter((o): o is string => !!o);
  return picked.length >= 3 ? picked : options.slice(0, 6);
}

/**
 * Medicines as a table with an always-open add row.
 * The row being typed (`draft`) lives in the parent so the live preview can show it.
 */
export function MedicineTable({
  medicines,
  onChange,
  draft,
  onDraftChange,
  medicineOptions,
  dosageOptions,
  mealOptions,
  durationOptions,
  language = DEFAULT_RX_LANGUAGE,
  weight = "",
  child = false,
  notice,
}: {
  medicines: Medicine[];
  onChange: (medicines: Medicine[]) => void;
  draft: Medicine;
  onDraftChange: (draft: Medicine) => void;
  medicineOptions: string[];
  dosageOptions: string[];
  mealOptions: string[];
  durationOptions: string[];
  /** The doctor's prescription language: sets the default meal, and Bangla doses use Bangla digits */
  language?: RxLanguage;
  /** Weight from the vitals, as typed */
  weight?: string;
  /** The patient is a child: offers the dose-by-weight helper */
  child?: boolean;
  /** Safety alerts for the medicine being typed, shown in the search list so the list never hides them */
  notice?: { level: "serious" | "caution"; text: string }[];
}) {
  const { toast } = useToast();
  // The latest list, so an Undo puts a line back into what is there now, not an old copy
  const latest = useRef(medicines);
  latest.current = medicines;
  // Child dose helper: the doctor types the mg/kg, the app does the arithmetic
  const [perKg, setPerKg] = useState("");
  const [basis, setBasis] = useState<"dose" | "day">("dose");
  const [times, setTimes] = useState("3");
  const kg = weightKg(weight);
  const worked = kg ? childDose({ kg, mgPerKg: Number(perKg), basis, timesPerDay: Number(times), name: draft.name }) : null;
  // A new row starts with this language's meal; Bangla doses and durations are typed in Bangla digits
  const blank = (): Medicine => ({ ...EMPTY_MEDICINE, meal: defaultMeal(language) });
  const digits = (v: string) => (language === "bn" ? toBanglaDigits(v) : v);
  // Index of the row loaded into the add row for editing, or null when adding a new one
  const [editing, setEditing] = useState<number | null>(null);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);

  const taper = draft.taper ?? [];
  const setTaper = (steps: TaperStep[]) => onDraftChange({ ...draft, taper: steps });
  const set = (patch: Partial<Medicine>) => onDraftChange({ ...draft, ...patch });

  const commit = () => {
    const steps = taper
      .map((s) => ({ dose: s.dose.trim(), duration: s.duration.trim() }))
      .filter((s) => s.dose || s.duration);
    const med: Medicine = {
      name: draft.name.trim(),
      dosage_type: draft.dosage_type,
      dose: draft.dose.trim(),
      duration: draft.duration.trim(),
      meal: draft.meal.trim(),
      others_instruction: draft.others_instruction.trim(),
      ...(steps.length > 0 ? { taper: steps } : {}),
    };
    if (!med.name) return;

    if (editing !== null && editing < medicines.length) {
      onChange(medicines.map((m, i) => (i === editing ? med : m)));
    } else if (!medicines.some((m) => JSON.stringify(m) === JSON.stringify(med))) {
      onChange([...medicines, med]);
    }
    setEditing(null);
    onDraftChange(blank());
    document.getElementById("rx-medicine-search")?.focus();
  };

  const startEdit = (index: number) => {
    setEditing(index);
    onDraftChange({ ...blank(), ...medicines[index] });
    document.getElementById("rx-medicine-search")?.focus();
  };

  const cancelEdit = () => {
    setEditing(null);
    onDraftChange(blank());
  };

  const remove = (index: number) => {
    const med = medicines[index];
    onChange(medicines.filter((_, i) => i !== index));
    if (editing === index) cancelEdit();
    else if (editing !== null && editing > index) setEditing(editing - 1);
    toast("info", `Removed ${med.name}`, {
      label: "Undo",
      onClick: () => {
        const now = latest.current;
        onChange([...now.slice(0, index), med, ...now.slice(index)]);
      },
    });
  };

  // Enter on a name with no dose yet goes on to the dose; Enter again adds it as it is
  const commitFromName = () => {
    if (draft.name.trim() && !draft.dose.trim() && taper.length === 0) {
      (document.querySelector('input[aria-label="Dose"]') as HTMLInputElement | null)?.focus();
      return;
    }
    commit();
  };

  const move = (from: number, to: number) => {
    if (from === to) return;
    const next = [...medicines];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onChange(next);
    if (editing !== null) cancelEdit();
  };

  const onEnter = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commit();
    }
  };

  const th = "px-2 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400";
  const input = "rx-input form-input h-8 min-w-0 px-2 py-1 text-[12.5px]";

  return (
    <div>
      <div className="scroll-shadow-x">
        <table className="w-full min-w-[560px] text-[13px]">
          <thead className="bg-slate-50 dark:bg-slate-800/50">
            <tr>
              <th className="w-7" />
              <th className={th}>Medicine</th>
              <th className={clsx(th, "w-[13%]")}>Dose</th>
              <th className={clsx(th, "w-[14%]")}>Duration</th>
              <th className={clsx(th, "w-[16%]")}>Meal</th>
              <th className={clsx(th, "w-[15%]")}>Instruction</th>
              <th className="w-[8.5rem]" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {medicines.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-5 text-center text-[12.5px] text-slate-400">
                  No medicines yet. Type a name below and press Enter.
                </td>
              </tr>
            )}
            {medicines.map((med, i) => (
              <tr
                key={i}
                draggable
                onDragStart={(e) => {
                  setDragFrom(i);
                  e.dataTransfer.effectAllowed = "move";
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(i);
                }}
                onDragEnd={() => {
                  setDragFrom(null);
                  setDragOver(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragFrom !== null) move(dragFrom, i);
                  setDragFrom(null);
                  setDragOver(null);
                }}
                className={clsx(
                  "align-top text-slate-800 dark:text-slate-100",
                  editing === i && "bg-amber-50 dark:bg-amber-500/10",
                  dragOver === i && dragFrom !== null && dragFrom !== i && "shadow-[inset_0_2px_0_0_#2c5dcb]",
                  dragFrom === i && "opacity-40"
                )}
              >
                <td className="cursor-grab pl-2 pt-2.5 text-slate-300" title="Drag to reorder">
                  <GripVertical size={14} aria-hidden />
                </td>
                <td className="px-2 py-2">
                  <span className="mr-1 tabular-nums text-slate-400">{i + 1}.</span>
                  {med.dosage_type && <span className="text-slate-500">{med.dosage_type} </span>}
                  <span className="font-medium">{med.name}</span>
                  {isTapered(med) && <span className="badge badge-neutral ml-1.5">Taper</span>}
                </td>
                <td className="px-2 py-2 tabular-nums">
                  {!isTapered(med) && !med.dose ? (
                    <span className="badge badge-warning" title="This line prints without a dose">
                      No dose
                    </span>
                  ) : (
                    taperSteps(med).map((s, j) => <div key={j}>{s.dose || "—"}</div>)
                  )}
                </td>
                <td className="px-2 py-2">
                  {taperSteps(med).map((s, j) => (
                    <div key={j}>{s.duration || "—"}</div>
                  ))}
                </td>
                <td className="px-2 py-2">{med.meal || "—"}</td>
                <td className="px-2 py-2 text-slate-600 dark:text-slate-300">{med.others_instruction || "—"}</td>
                <td className="whitespace-nowrap px-1 py-1.5 text-right">
                  {/* Reorder without dragging: keyboard and touch */}
                  <button type="button" onClick={() => move(i, i - 1)} disabled={i === 0} className="btn-icon h-7 w-7 disabled:opacity-30" aria-label={`Move ${med.name} up`} title="Move up">
                    <ArrowUp size={13} />
                  </button>
                  <button type="button" onClick={() => move(i, i + 1)} disabled={i === medicines.length - 1} className="btn-icon h-7 w-7 disabled:opacity-30" aria-label={`Move ${med.name} down`} title="Move down">
                    <ArrowDown size={13} />
                  </button>
                  <button type="button" onClick={() => startEdit(i)} className="btn-icon h-7 w-7" aria-label={`Edit ${med.name}`} title="Edit">
                    <Pencil size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(i)}
                    className="btn-icon ml-2 h-7 w-7 text-slate-400 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-500/10"
                    aria-label={`Remove ${med.name}`}
                    title="Remove"
                  >
                    <X size={14} />
                  </button>
                </td>
              </tr>
            ))}

            {/* Add / edit row */}
            <tr className="bg-primary-50/50 dark:bg-primary-500/5">
              <td className="pl-2 text-primary-600">
                <Plus size={15} aria-hidden />
              </td>
              <td className="px-2 py-2">
                <MedicineSearch value={draft.name} onChange={(name) => set({ name })} onCommit={commitFromName} ownOptions={medicineOptions} notice={notice} className={clsx(input, "w-full")} />
              </td>
              <td className="px-1 py-2">
                <input type="text" list="rx-dose-list" value={draft.dose} onChange={(e) => set({ dose: digits(e.target.value) })} onKeyDown={onEnter} placeholder="Dose" aria-label="Dose" className={clsx(input, "w-full")} />
              </td>
              <td className="px-1 py-2">
                <input type="text" list="rx-duration-list" value={draft.duration} onChange={(e) => set({ duration: digits(e.target.value) })} onKeyDown={onEnter} placeholder="Duration" aria-label="Duration" className={clsx(input, "w-full")} />
              </td>
              <td className="px-1 py-2">
                <input type="text" list="rx-meal-list" value={draft.meal} onChange={(e) => set({ meal: e.target.value })} onKeyDown={onEnter} placeholder="Meal" aria-label="Meal" className={clsx(input, "w-full")} />
              </td>
              <td className="px-1 py-2">
                <input type="text" value={draft.others_instruction} onChange={(e) => set({ others_instruction: e.target.value })} onKeyDown={onEnter} placeholder="Instruction" aria-label="Instruction" className={clsx(input, "w-full")} />
              </td>
              <td className="px-1 py-2 text-right">
                <button type="button" onClick={commit} className="btn-secondary btn-sm h-8 px-2.5">
                  {editing !== null ? "Update" : "Add"}
                </button>
              </td>
            </tr>

            {/* Taper steps for the row being typed */}
            {taper.length > 0 && (
              <tr className="bg-primary-50/50 dark:bg-primary-500/5">
                <td />
                <td colSpan={6} className="px-2 pt-1 text-[11.5px] text-slate-500 dark:text-slate-400">
                  Each step follows the one before, e.g. 1+1+1 for 3 days, then 1+0+1 for 3 days. The paper prints them in order.
                </td>
              </tr>
            )}
            {taper.map((step, i) => (
              <tr key={`taper-${i}`} className="bg-primary-50/50 dark:bg-primary-500/5">
                <td />
                <td className="px-2 py-1 text-right text-[11px] text-slate-500">then (step {i + 2})</td>
                <td className="px-1 py-1">
                  <input type="text" list="rx-dose-list" value={step.dose} onChange={(e) => setTaper(taper.map((s, idx) => (idx === i ? { ...s, dose: digits(e.target.value) } : s)))} onKeyDown={onEnter} placeholder="Dose" aria-label={`Taper step ${i + 2} dose`} className={clsx(input, "w-full")} />
                </td>
                <td className="px-1 py-1">
                  <input type="text" list="rx-duration-list" value={step.duration} onChange={(e) => setTaper(taper.map((s, idx) => (idx === i ? { ...s, duration: digits(e.target.value) } : s)))} onKeyDown={onEnter} placeholder="Duration" aria-label={`Taper step ${i + 2} duration`} className={clsx(input, "w-full")} />
                </td>
                <td colSpan={2} />
                <td className="px-1 py-1 text-right">
                  <button type="button" onClick={() => setTaper(taper.filter((_, idx) => idx !== i))} className="btn-icon h-7 w-7 text-red-500" aria-label={`Remove taper step ${i + 2}`}>
                    <X size={14} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* One-click dose and duration */}
      <div className="flex flex-wrap items-center gap-1 border-t border-slate-100 px-3 py-2 dark:border-slate-800">
        <span className="mr-0.5 text-[11px] text-slate-400">Dose</span>
        {quickDoses(dosageOptions).map((d) => (
          <button key={d} type="button" onClick={() => set({ dose: d })} className={clsx("rx-chip", draft.dose === d && "rx-chip-on")}>
            {d}
          </button>
        ))}
        <span className="ml-3 mr-0.5 text-[11px] text-slate-400">Days</span>
        {quickDurations(durationOptions).map((d) => (
          <button key={d} type="button" onClick={() => set({ duration: d })} className={clsx("rx-chip", draft.duration === d && "rx-chip-on")}>
            {d}
          </button>
        ))}
        <span className="ml-auto flex items-center gap-1">
          {editing !== null && (
            <button type="button" onClick={cancelEdit} className="rx-chip">
              Cancel edit
            </button>
          )}
          <button
            type="button"
            onClick={() => setTaper([...taper, { dose: "", duration: draft.duration }])}
            className="rx-chip"
            title="Add another dose step, e.g. 1+0+1 for 3 days after 1+1+1 for 3 days"
          >
            + Taper
          </button>
        </span>
      </div>

      {child && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 px-3 py-2 text-[12px] text-slate-600 dark:border-slate-800 dark:text-slate-300">
          <span className="text-[11px] text-slate-400">Child dose</span>
          {!kg ? (
            <span>Enter the weight in Vitals to work out a dose.</span>
          ) : (
            <>
              <span className="font-medium">{kg} kg ×</span>
              <input type="text" inputMode="decimal" value={perKg} onChange={(e) => setPerKg(e.target.value)} placeholder="mg/kg" aria-label="Dose in mg per kg" className={clsx(input, "w-16")} />
              <select value={basis} onChange={(e) => setBasis(e.target.value as "dose" | "day")} aria-label="mg per kg is for one dose or the whole day" className={clsx(input, "w-auto")}>
                <option value="dose">mg/kg per dose</option>
                <option value="day">mg/kg per day</option>
              </select>
              <input type="text" inputMode="numeric" value={times} onChange={(e) => setTimes(e.target.value)} aria-label="Times a day" className={clsx(input, "w-10")} />
              <span>times a day</span>
              {worked && (
                <>
                  <span className="font-semibold text-slate-800 dark:text-slate-100">
                    = {worked.mgPerDose} mg{worked.ml !== null ? ` (${worked.ml} ml)` : ""} per dose
                  </span>
                  <button type="button" onClick={() => set({ dose: digits(childDoseText(worked, Number(times), language)) })} className="rx-chip">
                    Use as dose
                  </button>
                </>
              )}
            </>
          )}
        </div>
      )}

      {/* The dropdowns list only what is not already a quick-pick chip, so nothing shows twice */}
      <datalist id="rx-dose-list">
        {dosageOptions.filter((d) => !quickDoses(dosageOptions).includes(d)).map((d) => (
          <option key={d} value={d} />
        ))}
      </datalist>
      <datalist id="rx-duration-list">
        {durationOptions.filter((d) => !quickDurations(durationOptions).includes(d)).map((d) => (
          <option key={d} value={d} />
        ))}
      </datalist>
      <datalist id="rx-meal-list">
        {mealOptions.map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>
    </div>
  );
}
