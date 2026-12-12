"use client";

import { useEffect, useState } from "react";

interface ChamberOption {
  id: number;
  name: string;
  address?: string | null;
}

/**
 * Tick boxes for the chambers a doctor or staff member works at.
 * Lists the chambers the signed-in user may assign (all for an admin,
 * their own for a doctor).
 */
export function ChamberPicker({
  value,
  onChange,
  hint,
}: {
  value: number[];
  onChange: (ids: number[]) => void;
  hint?: string;
}) {
  const [chambers, setChambers] = useState<ChamberOption[] | null>(null);

  useEffect(() => {
    fetch("/api/chambers")
      .then((r) => r.json())
      .then((rows) => setChambers(Array.isArray(rows) ? rows : []))
      .catch(() => setChambers([]));
  }, []);

  const toggle = (id: number) =>
    onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);

  return (
    <div>
      <span className="form-label">Chambers</span>
      {hint && <p className="form-hint mb-2">{hint}</p>}
      {chambers === null ? (
        <p className="text-xs text-slate-400">Loading chambers…</p>
      ) : chambers.length === 0 ? (
        <p className="text-xs text-slate-500">No chambers yet. Add one in Settings → Chambers first.</p>
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {chambers.map((c) => {
            const checked = value.includes(c.id);
            return (
              <label
                key={c.id}
                className={`flex cursor-pointer items-center gap-2 rounded-lg border p-3 transition-colors ${
                  checked ? "border-primary-500 bg-primary-50" : "border-slate-200 hover:bg-slate-50"
                }`}
              >
                <input type="checkbox" checked={checked} onChange={() => toggle(c.id)} className="rounded" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-slate-800">{c.name}</span>
                  {c.address && <span className="block truncate text-xs text-slate-500">{c.address}</span>}
                </span>
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}

export const CHAMBER_HINTS: Record<string, string> = {
  doctor: "The chambers this doctor sees patients at. They choose one when they log in.",
  staff: "Staff can register patients and book appointments for every doctor of the chambers ticked here.",
  supervisor: "Staff can register patients and book appointments for every doctor of the chambers ticked here.",
};
