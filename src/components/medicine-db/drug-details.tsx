"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";

const SECTIONS: [string, string][] = [
  ["indications", "Indications"],
  ["adultDose", "Adult dose"],
  ["childDose", "Child dose"],
  ["renalDose", "Renal dose"],
  ["administration", "Administration"],
  ["contraIndications", "Contraindications"],
  ["precautions", "Precautions"],
  ["pregnancyLactation", "Pregnancy and lactation"],
  ["interactions", "Interactions"],
  ["adverseEffects", "Adverse effects"],
  ["mechanismOfAction", "Mechanism of action"],
  ["availableAs", "Available as"],
  ["note", "Note"],
];

/** Everything the medicine database holds about one medicine. */
export function DrugDetails({ id, onClose, onSameGeneric }: { id: number; onClose: () => void; onSameGeneric?: (generic: string) => void }) {
  const [d, setD] = useState<Record<string, string> | null>(null);
  useEffect(() => {
    setD(null);
    fetch(`/api/medicine-db/${id}`).then(async (r) => r.ok && setD(await r.json()));
  }, [id]);
  return (
    <div className="card space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{d?.fullName ?? "Loading..."}</h3>
          {d && (
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {onSameGeneric ? (
                <button type="button" className="text-primary-700 hover:underline dark:text-primary-300" onClick={() => onSameGeneric(d.genericName)}>{d.genericName}</button>
              ) : (
                d.genericName
              )}{" "}
              · {d.manufacturer}
              {d.priceBdt && <> · ৳{d.priceBdt}</>}
              {d.packSize && <> · {d.packSize}</>}
            </p>
          )}
        </div>
        <button type="button" onClick={onClose} aria-label="Close"><X size={16} className="text-slate-400" /></button>
      </div>
      {d &&
        SECTIONS.filter(([k]) => d[k]?.trim()).map(([k, label]) => (
          <div key={k}>
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{label}</h4>
            <p className="whitespace-pre-line text-[13px] text-slate-700 dark:text-slate-200">{d[k]}</p>
          </div>
        ))}
    </div>
  );
}
