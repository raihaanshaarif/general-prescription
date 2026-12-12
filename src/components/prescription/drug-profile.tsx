"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus, X } from "lucide-react";
import { loadMedicineIndex } from "@/lib/medicine-index-client";
import { searchIndex, type MedicineIndex } from "@/lib/medicine-index";

/** What doctors usually write for an allergy to a whole class */
const ALLERGY_CLASSES = ["Penicillin", "Cephalosporins", "Sulfa drugs", "NSAIDs", "Aspirin", "Local anaesthetic", "Macrolides", "Quinolones", "Tetracyclines", "Opioids"];

function ChipField({
  label,
  hint,
  items,
  onChange,
  index,
  fixed = [],
  placeholder,
  tone,
  busy,
}: {
  label: string;
  hint: string;
  items: string[];
  onChange: (items: string[]) => void;
  index: MedicineIndex | null;
  fixed?: string[];
  placeholder: string;
  tone: "slate" | "rose";
  busy: boolean;
}) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const generics = useMemo(() => (index ? [...new Set(index.entries.map((e) => e.genericName))].sort() : []), [index]);
  const q = text.trim().toLowerCase();
  const suggestions = useMemo(() => {
    if (q.length < 2) return [];
    const out = [...fixed.filter((f) => f.toLowerCase().includes(q)), ...generics.filter((g) => g.toLowerCase().startsWith(q)).slice(0, 5)];
    if (index && tone === "slate") out.push(...searchIndex(index, q, 6).map((d) => d.fullName));
    return [...new Set(out)].filter((s) => !items.some((i) => i.toLowerCase() === s.toLowerCase())).slice(0, 9);
  }, [q, fixed, generics, index, items, tone]);

  const add = (value: string) => {
    const v = value.trim();
    setText("");
    setOpen(false);
    if (!v || items.some((i) => i.toLowerCase() === v.toLowerCase())) return;
    onChange([...items, v]);
  };
  const chip = tone === "rose" ? "bg-rose-50 text-rose-800 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-200 dark:ring-rose-500/30" : "bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700";

  return (
    <div>
      <div className="flex items-baseline gap-2">
        <span className="text-[12px] font-semibold text-slate-700 dark:text-slate-200">{label}</span>
        <span className="text-[11px] text-slate-400">{hint}</span>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-1.5">
        {items.map((item) => (
          <span key={item} className={`inline-flex items-center gap-1 rounded-full py-0.5 pl-2.5 pr-1 text-[12px] font-medium ring-1 ${chip}`}>
            {item}
            <button type="button" disabled={busy} onClick={() => onChange(items.filter((i) => i !== item))} aria-label={`Remove ${item}`} className="rounded-full p-0.5 opacity-60 hover:bg-black/10 hover:opacity-100">
              <X size={11} aria-hidden />
            </button>
          </span>
        ))}
        <div className="relative">
          <div className="flex items-center gap-1">
            <input
              value={text}
              disabled={busy}
              onChange={(e) => {
                setText(e.target.value);
                setOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  add(text);
                }
                if (e.key === "Escape") setOpen(false);
              }}
              onBlur={() => setTimeout(() => setOpen(false), 150)}
              placeholder={placeholder}
              aria-label={label}
              className="form-input h-7 w-52 px-2 py-0.5 text-[12px]"
            />
            {text.trim() && (
              <button type="button" onClick={() => add(text)} className="btn-ghost btn-sm !h-7 !px-2" aria-label={`Add ${text.trim()}`}>
                <Plus size={13} aria-hidden /> Add
              </button>
            )}
          </div>
          {open && suggestions.length > 0 && (
            <ul className="absolute left-0 top-full z-30 mt-1 max-h-56 w-72 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
              {suggestions.map((s) => (
                <li key={s}>
                  <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => add(s)} className="block w-full truncate px-3 py-1.5 text-left text-[12.5px] text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800">
                    {s}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

export type DrugProfile = { currentMedicines: string[]; drugAllergies: string[]; pregnancyStatus?: string | null; pregnancyNotedAt?: string | Date | null };

/**
 * What the patient already takes, is allergic to, and (for women) whether she is pregnant or
 * breastfeeding. Each change is saved at once; every new prescription is checked against all three.
 */
export function DrugProfileEditor({ patientId, gender, profile, onChange }: { patientId: number; gender?: string; profile: DrugProfile; onChange: (next: DrugProfile) => void }) {
  const [index, setIndex] = useState<MedicineIndex | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    loadMedicineIndex().then(setIndex);
  }, []);

  const save = async (patch: Partial<DrugProfile>) => {
    const before = profile;
    onChange({ ...before, ...patch }); // show it at once; put it back if the save fails
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/patients/${patientId}/medicines`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Could not save");
      onChange(await res.json());
    } catch (e) {
      onChange(before);
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const noted = profile.pregnancyNotedAt ? new Date(profile.pregnancyNotedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "";
  const option = (value: "pregnant" | "breastfeeding" | null, label: string) => (
    <button
      type="button"
      disabled={busy}
      aria-pressed={(profile.pregnancyStatus ?? null) === value}
      onClick={() => save({ pregnancyStatus: value })}
      className={`rounded-full px-2.5 py-0.5 text-[12px] font-medium ring-1 ${(profile.pregnancyStatus ?? null) === value ? (value ? "bg-rose-600 text-white ring-rose-600" : "bg-slate-700 text-white ring-slate-700") : "bg-white text-slate-600 ring-slate-200 hover:ring-slate-300 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700"}`}
    >
      {label}
    </button>
  );

  return (
    <div className="space-y-2.5">
      <ChipField label="Already takes" hint="Long-term medicines, by brand or generic name" items={profile.currentMedicines} onChange={(items) => save({ currentMedicines: items })} index={index} placeholder="e.g. Warfarin, Ecosprin 75" tone="slate" busy={busy} />
      <ChipField label="Drug allergies" hint="A medicine or a class" items={profile.drugAllergies} onChange={(items) => save({ drugAllergies: items })} index={index} fixed={ALLERGY_CLASSES} placeholder="e.g. Penicillin" tone="rose" busy={busy} />
      {(gender ?? "").toLowerCase() !== "male" && (
        <div>
          <div className="flex items-baseline gap-2">
            <span className="text-[12px] font-semibold text-slate-700 dark:text-slate-200">Pregnancy</span>
            <span className="text-[11px] text-slate-400">{profile.pregnancyStatus && noted ? `Recorded ${noted}. Check it is still so.` : "Medicines are checked for safety in pregnancy and breastfeeding"}</span>
          </div>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {option(null, "Neither")}
            {option("pregnant", "Pregnant")}
            {option("breastfeeding", "Breastfeeding")}
          </div>
        </div>
      )}
      {error && <p className="text-[12px] text-rose-600">{error}</p>}
    </div>
  );
}
