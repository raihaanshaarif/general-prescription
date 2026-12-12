"use client";

import { useState } from "react";
import clsx from "clsx";
import {
  JAW_REGIONS,
  investigationBillTotal,
  investigationCharge,
  investigationKey,
  type InvestigationItem,
  type InvestigationOption,
  type InvestigationToothMode,
  type PendingInvestigation,
} from "@/lib/investigations";
import { formatDate } from "@/lib/utils";

// FDI numbering, laid out as the dentist faces the patient:
// patient's right on the left of each row.
const PERMANENT_ROWS = {
  upper: [[18, 17, 16, 15, 14, 13, 12, 11], [21, 22, 23, 24, 25, 26, 27, 28]],
  lower: [[48, 47, 46, 45, 44, 43, 42, 41], [31, 32, 33, 34, 35, 36, 37, 38]],
};
const PRIMARY_ROWS = {
  upper: [[55, 54, 53, 52, 51], [61, 62, 63, 64, 65]],
  lower: [[85, 84, 83, 82, 81], [71, 72, 73, 74, 75]],
};

type Dentition = "Permanent" | "Primary";

function quickPicks(dentition: Dentition): { label: string; teeth: number[] }[] {
  const q = (quadrant: number, from: number, to: number) => {
    const out: number[] = [];
    for (let p = from; p <= to; p++) out.push(quadrant * 10 + p);
    return out;
  };
  if (dentition === "Primary") {
    return [
      { label: "UR", teeth: q(5, 1, 5) },
      { label: "UL", teeth: q(6, 1, 5) },
      { label: "LL", teeth: q(7, 1, 5) },
      { label: "LR", teeth: q(8, 1, 5) },
      { label: "Upper anterior", teeth: [...q(5, 1, 3), ...q(6, 1, 3)] },
      { label: "Lower anterior", teeth: [...q(8, 1, 3), ...q(7, 1, 3)] },
    ];
  }
  return [
    { label: "UR", teeth: q(1, 1, 8) },
    { label: "UL", teeth: q(2, 1, 8) },
    { label: "LL", teeth: q(3, 1, 8) },
    { label: "LR", teeth: q(4, 1, 8) },
    { label: "Upper anterior", teeth: [...q(1, 1, 3), ...q(2, 1, 3)] },
    { label: "Lower anterior", teeth: [...q(4, 1, 3), ...q(3, 1, 3)] },
    { label: "Right posterior", teeth: [...q(1, 4, 7), ...q(4, 4, 7)] },
    { label: "Left posterior", teeth: [...q(2, 4, 7), ...q(3, 4, 7)] },
  ];
}

function ToothPicker({
  teeth,
  defaultDentition,
  onChange,
  onDone,
}: {
  teeth: number[];
  defaultDentition: Dentition;
  onChange: (teeth: number[]) => void;
  onDone: () => void;
}) {
  const hasPrimary = teeth.some((t) => t >= 51);
  const hasPermanent = teeth.some((t) => t < 51);
  const [dentition, setDentition] = useState<Dentition>(
    hasPrimary && !hasPermanent ? "Primary" : hasPermanent ? "Permanent" : defaultDentition
  );
  const rows = dentition === "Primary" ? PRIMARY_ROWS : PERMANENT_ROWS;
  const selected = new Set(teeth);

  const set = (next: Set<number>) => onChange(Array.from(next).sort((a, b) => a - b));
  const toggle = (n: number) => {
    const next = new Set(selected);
    if (next.has(n)) next.delete(n);
    else next.add(n);
    set(next);
  };
  const toggleGroup = (group: number[]) => {
    const next = new Set(selected);
    const allOn = group.every((n) => next.has(n));
    group.forEach((n) => (allOn ? next.delete(n) : next.add(n)));
    set(next);
  };

  const cell = (n: number) => (
    <button
      key={n}
      type="button"
      onClick={() => toggle(n)}
      aria-pressed={selected.has(n)}
      className={clsx(
        "h-7 min-w-0 flex-1 rounded-sm border px-0 text-[10px] font-medium tabular-nums transition-colors",
        selected.has(n)
          ? "border-primary-600 bg-primary-600 text-white"
          : "border-slate-200 bg-white text-slate-600 hover:border-primary-400 hover:bg-primary-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
      )}
    >
      {n}
    </button>
  );

  const row = (halves: number[][]) => (
    <div className="flex items-center gap-0.5">
      <div className="flex min-w-0 flex-1 gap-px">{halves[0].map(cell)}</div>
      <div className="h-7 w-px bg-slate-300 dark:bg-slate-600" aria-hidden />
      <div className="flex min-w-0 flex-1 gap-px">{halves[1].map(cell)}</div>
    </div>
  );

  return (
    <div className="mt-2 space-y-2 rounded-md border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-900">
      <div className="flex flex-wrap items-center gap-1">
        {quickPicks(dentition).map((qp) => (
          <button
            key={qp.label}
            type="button"
            onClick={() => toggleGroup(qp.teeth)}
            className="rounded border border-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 hover:border-primary-400 hover:text-primary-700 dark:border-slate-700 dark:text-slate-300"
          >
            {qp.label}
          </button>
        ))}
        <div className="ml-auto flex overflow-hidden rounded border border-slate-200 text-[10px] dark:border-slate-700">
          {(["Permanent", "Primary"] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDentition(d)}
              className={clsx(
                "px-1.5 py-0.5 font-medium",
                dentition === d
                  ? "bg-primary-600 text-white"
                  : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              )}
            >
              {d}
            </button>
          ))}
        </div>
      </div>
      <div className="space-y-1">
        {row(rows.upper)}
        <div className="h-px bg-slate-300 dark:bg-slate-600" aria-hidden />
        {row(rows.lower)}
      </div>
      <div className="flex items-center justify-between">
        <span className="text-[10px] text-slate-500">
          {teeth.length === 0 ? "Tap the teeth to X-ray" : `${teeth.length} selected`}
        </span>
        <div className="flex gap-1">
          {teeth.length > 0 && (
            <button type="button" onClick={() => onChange([])} className="btn-ghost btn-sm text-[11px]">
              Clear
            </button>
          )}
          <button type="button" onClick={onDone} className="btn-primary btn-sm text-[11px]">
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

function JawPicker({ region, onChange }: { region?: string; onChange: (region: string) => void }) {
  return (
    <div className="mt-2 flex flex-wrap gap-1">
      {JAW_REGIONS.map((r) => (
        <button
          key={r}
          type="button"
          onClick={() => onChange(r)}
          className={clsx(
            "rounded border px-2 py-1 text-[11px] font-medium",
            region === r
              ? "border-primary-600 bg-primary-600 text-white"
              : "border-slate-200 text-slate-600 hover:border-primary-400 dark:border-slate-700 dark:text-slate-300"
          )}
        >
          {r}
        </button>
      ))}
    </div>
  );
}

/**
 * Investigation list for the prescription editor. Investigations set to ask
 * for teeth (Settings → Investigations) open a tooth picker when added.
 */
export function InvestigationList({
  items,
  options,
  teethType,
  pending = [],
  onUpdate,
}: {
  items: InvestigationItem[];
  options: InvestigationOption[];
  teethType: Dentition;
  /** Tests ordered at earlier visits without a result yet. */
  pending?: PendingInvestigation[];
  onUpdate: (items: InvestigationItem[]) => void;
}) {
  const [newItem, setNewItem] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [group, setGroup] = useState<string | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [editingResult, setEditingResult] = useState<number | null>(null);

  const currentKeys = new Set(items.map(investigationKey));
  const stillPending = pending.filter((p) => !currentKeys.has(investigationKey(p)));

  const optionFor = (name: string) => options.find((o) => o.name.toLowerCase() === name.toLowerCase());
  const canBill = (name: string) => !!optionFor(name)?.inChamber;

  // A test ordered earlier is done in the chamber today: it joins today's list and today's bill
  const doPendingHere = (p: PendingInvestigation) => {
    onUpdate([
      ...items,
      {
        name: p.name,
        teeth: p.teeth,
        region: p.region,
        orderedOn: p.orderedOn,
        doneHere: true,
        price: investigationCharge(optionFor(p.name), p),
      },
    ]);
  };

  const toggleDoneHere = (index: number) => {
    const item = items[index];
    if (item.doneHere) update(index, { doneHere: undefined, price: undefined });
    else update(index, { doneHere: true, price: investigationCharge(optionFor(item.name), item) });
  };

  // Choosing more or fewer teeth re-prices the test, unless the charge was typed by hand
  const changeTeeth = (index: number, teeth: number[]) => {
    const item = items[index];
    const option = optionFor(item.name);
    const patch: Partial<InvestigationItem> = { teeth, region: undefined };
    if (item.doneHere && (item.price ?? 0) === investigationCharge(option, item)) {
      patch.price = investigationCharge(option, { teeth });
    }
    update(index, patch);
  };

  const recordResult = (p: PendingInvestigation) => {
    onUpdate([...items, { name: p.name, teeth: p.teeth, region: p.region, orderedOn: p.orderedOn, result: "" }]);
    setEditingResult(items.length);
  };

  const modeFor = (item: InvestigationItem): InvestigationToothMode => {
    const option = options.find((o) => o.name.toLowerCase() === item.name.toLowerCase());
    if (option && option.toothMode !== "none") return option.toothMode;
    if (item.region) return "jaw";
    if (item.teeth.length > 0) return "teeth";
    return option?.toothMode ?? "none";
  };

  // The dropdown is for searching; before anything is typed the chips below offer the common tests
  const typed = newItem.trim().toLowerCase();
  const filteredOptions = typed ? options.filter((o) => o.name.toLowerCase().includes(typed)) : [];

  // One-click chips for the first few tests; tests without teeth disappear once added
  // All of them, since the dropdown only opens once something is typed. Hidden while typing.
  // When the tests have groups (X-rays, Blood tests ...), a group button narrows the chips to it.
  const groupNames = Array.from(new Set(options.map((o) => o.group).filter((g): g is string => !!g)));
  const inGroup = group !== null && groupNames.includes(group);
  const quick = typed
    ? []
    : options.filter(
        (o) => (!inGroup || o.group === group) && (o.toothMode !== "none" || !items.some((i) => i.name.toLowerCase() === o.name.toLowerCase()))
      );

  const add = (rawName: string) => {
    const name = rawName.trim();
    setNewItem("");
    if (!name) return;
    const option = options.find((o) => o.name.toLowerCase() === name.toLowerCase());
    const finalName = option?.name ?? name;
    const mode = option?.toothMode ?? "none";
    // Tests without teeth only need to be listed once
    if (mode === "none" && items.some((i) => i.name.toLowerCase() === finalName.toLowerCase())) return;
    onUpdate([...items, { name: finalName, teeth: [] }]);
    if (mode !== "none") setEditing(items.length);
  };

  const update = (index: number, patch: Partial<InvestigationItem>) =>
    onUpdate(items.map((item, i) => (i === index ? { ...item, ...patch } : item)));

  const remove = (index: number) => {
    onUpdate(items.filter((_, i) => i !== index));
    const shift = (e: number | null) => (e === null || e === index ? null : e > index ? e - 1 : e);
    setEditing(shift);
    setEditingResult(shift);
  };

  return (
    <div className="p-3 space-y-2">
      {stillPending.length > 0 && (
        <div className="rounded-md border border-amber-200 bg-amber-50 p-2 dark:border-amber-900/60 dark:bg-amber-950/30">
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-300">
            Pending from earlier visits
          </p>
          <ul className="space-y-1">
            {stillPending.map((p) => (
              <li key={`${investigationKey(p)}|${p.orderedOn}`} className="flex items-center gap-2 text-[12px] text-slate-700 dark:text-slate-200">
                <span className="min-w-0 flex-1">
                  {p.name}
                  {p.teeth.length > 0 && <span className="text-slate-500"> · {p.teeth.join(", ")}</span>}
                  {p.region && <span className="text-slate-500"> · {p.region}</span>}
                  <span className="ml-1 text-[10px] text-slate-400">ordered {formatDate(p.orderedOn)}</span>
                </span>
                {p.doneHere ? (
                  <span className="badge badge-completed shrink-0 text-[10px]">Done here</span>
                ) : (
                  canBill(p.name) && (
                    <button
                      type="button"
                      onClick={() => doPendingHere(p)}
                      className="btn-primary btn-sm shrink-0 text-[11px]"
                      title="Done in the chamber today: adds it to today's investigation bill"
                    >
                      Done here
                    </button>
                  )
                )}
                <button type="button" onClick={() => recordResult(p)} className="btn-secondary btn-sm shrink-0 text-[11px]">
                  Record result
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <ul className="space-y-1 mb-1">
        {items.map((item, i) => {
          const mode = modeFor(item);
          const needsSelection = mode !== "none" && item.teeth.length === 0 && !item.region;
          return (
            <li
              key={i}
              className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-[12px] text-slate-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-200"
            >
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => remove(i)}
                  aria-label={`Remove ${item.name}`}
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-red-500 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40"
                >
                  ⊗
                </button>
                <span className="min-w-0 flex-1">
                  {item.name}
                  {item.orderedOn && (
                    <span className="ml-1 text-[10px] text-slate-400">ordered {formatDate(item.orderedOn)}</span>
                  )}
                </span>
                {(item.doneHere || canBill(item.name)) && (
                  <button
                    type="button"
                    onClick={() => toggleDoneHere(i)}
                    aria-pressed={!!item.doneHere}
                    className={clsx(
                      "shrink-0 rounded px-2 py-0.5 text-[11px] font-medium",
                      item.doneHere
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                        : "border border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    )}
                    title={
                      item.doneHere
                        ? "Billed on this visit. Click to take it off the bill."
                        : "Done in the chamber: adds it to this visit's investigation bill"
                    }
                  >
                    {item.doneHere ? "✓ Done here" : "Done here"}
                  </button>
                )}
                {item.doneHere && (
                  <span className="flex shrink-0 items-center gap-0.5 text-[11px] text-slate-500">
                    ৳
                    <input
                      type="number"
                      min={0}
                      step="any"
                      inputMode="decimal"
                      value={item.price ? item.price : ""}
                      onChange={(e) => update(i, { price: Math.max(0, parseFloat(e.target.value) || 0) })}
                      placeholder="0"
                      aria-label={`Charge for ${item.name}`}
                      className="form-input h-6 w-20 px-1.5 py-0 text-[11px]"
                    />
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setEditingResult(editingResult === i ? null : i)}
                  className="shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium text-slate-500 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800"
                  title="Write the report or finding"
                >
                  {item.result?.trim() ? "Edit result" : "+ Result"}
                </button>
                {mode !== "none" && (
                  <button
                    type="button"
                    onClick={() => setEditing(editing === i ? null : i)}
                    className={clsx(
                      "shrink-0 rounded px-2 py-0.5 text-[11px] font-medium",
                      needsSelection
                        ? "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
                        : "bg-primary-50 text-primary-700 dark:bg-primary-950/40 dark:text-primary-300"
                    )}
                    title={mode === "jaw" ? "Choose jaw" : "Choose teeth"}
                  >
                    {item.teeth.length > 0
                      ? item.teeth.join(", ")
                      : item.region
                        ? item.region
                        : mode === "jaw"
                          ? "Choose jaw"
                          : "Choose teeth"}
                  </button>
                )}
              </div>
              {editing === i && mode === "teeth" && (
                <ToothPicker
                  teeth={item.teeth}
                  defaultDentition={teethType}
                  onChange={(teeth) => changeTeeth(i, teeth)}
                  onDone={() => setEditing(null)}
                />
              )}
              {item.result?.trim() && editingResult !== i && (
                <p className="mt-1 ml-8 whitespace-pre-wrap text-[11px] text-slate-600 dark:text-slate-300">
                  <span className="font-semibold text-slate-500">Result: </span>
                  {item.result}
                </p>
              )}
              {editingResult === i && (
                <div className="mt-2 ml-8 space-y-1">
                  <textarea
                    rows={2}
                    autoFocus
                    value={item.result ?? ""}
                    onChange={(e) => update(i, { result: e.target.value })}
                    placeholder="Report / finding, e.g. Periapical radiolucency 36 or RBS 8.2 mmol/L"
                    aria-label={`Result for ${item.name}`}
                    className="form-input w-full text-xs"
                  />
                  <div className="flex justify-end">
                    <button type="button" onClick={() => setEditingResult(null)} className="btn-primary btn-sm text-[11px]">
                      Done
                    </button>
                  </div>
                </div>
              )}
              {editing === i && mode === "jaw" && (
                <JawPicker
                  region={item.region}
                  onChange={(region) => {
                    update(i, { region, teeth: [] });
                    setEditing(null);
                  }}
                />
              )}
            </li>
          );
        })}
      </ul>
      {items.some((item) => item.doneHere) && (
        <p className="flex items-center justify-between rounded-md bg-emerald-50 px-3 py-1.5 text-[11px] text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300">
          <span>Investigation bill for this visit</span>
          <span className="font-semibold">৳ {investigationBillTotal(items).toLocaleString("en-IN")}</span>
        </p>
      )}
      <div className="flex items-center gap-2 border-t border-slate-200/80 pt-2 dark:border-slate-800/70">
        <span className="text-primary-600 text-base">⊕</span>
        <div className="relative flex-1">
          <input
            type="text"
            value={newItem}
            onChange={(e) => {
              setNewItem(e.target.value);
              setIsOpen(true);
            }}
            onFocus={() => setIsOpen(true)}
            onBlur={() => {
              setTimeout(() => setIsOpen(false), 120);
              if (newItem.trim()) add(newItem);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add(newItem);
                setIsOpen(false);
              }
            }}
            id="rx-investigation-input"
            placeholder="Type a test, or pick one below…"
            className="form-input text-xs py-2 w-full"
          />
          {isOpen && filteredOptions.length > 0 && (
            <ul className="absolute z-10 mt-1 max-h-40 w-full overflow-auto rounded-md border border-slate-200 bg-white shadow-popover dark:border-slate-700 dark:bg-slate-900">
              {filteredOptions.map((option) => (
                <li key={option.name}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      add(option.name);
                      setIsOpen(false);
                    }}
                    className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <span>{option.name}</span>
                    {option.toothMode !== "none" && (
                      <span className="text-[10px] text-slate-400">
                        {option.toothMode === "jaw" ? "jaw" : "teeth"}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      {!typed && groupNames.length > 1 && (
        <div className="flex flex-wrap gap-1 pl-6" role="group" aria-label="Investigation groups">
          {groupNames.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setGroup(group === g ? null : g)}
              aria-pressed={group === g}
              className={`rounded border px-1.5 py-0.5 text-[11px] font-medium transition-colors ${
                group === g
                  ? "border-primary-600 bg-primary-600 text-white"
                  : "border-slate-200 text-slate-600 hover:border-primary-300 hover:text-primary-700 dark:border-slate-700 dark:text-slate-300"
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      )}
      {quick.length > 0 && (
        <div className="flex flex-wrap gap-1 pl-6">
          {quick.map((o) => (
            <button key={o.name} type="button" onClick={() => add(o.name)} className="rx-chip">
              + {o.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
