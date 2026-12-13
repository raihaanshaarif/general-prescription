"use client";

import { useRef, useState } from "react";
import clsx from "clsx";
import { Check, Plus, X } from "lucide-react";
import { useToast } from "@/components/toast";
import {
  investigationBillTotal,
  investigationCharge,
  investigationKey,
  type InvestigationItem,
  type InvestigationOption,
  type PendingInvestigation,
} from "@/lib/investigations";
import { formatDate } from "@/lib/utils";

/** Investigation list for the prescription editor. */
export function InvestigationList({
  items,
  options,
  pending = [],
  onUpdate,
}: {
  items: InvestigationItem[];
  options: InvestigationOption[];
  /** Tests ordered at earlier visits without a result yet. */
  pending?: PendingInvestigation[];
  onUpdate: (items: InvestigationItem[]) => void;
}) {
  const [newItem, setNewItem] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [group, setGroup] = useState<string | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [editingResult, setEditingResult] = useState<number | null>(null);
  // The quick chips show the first few until asked for all
  const [allChips, setAllChips] = useState(false);
  const { toast } = useToast();
  const latest = useRef(items);
  latest.current = items;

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
        orderedOn: p.orderedOn,
        doneHere: true,
        price: investigationCharge(optionFor(p.name)),
      },
    ]);
  };

  const toggleDoneHere = (index: number) => {
    const item = items[index];
    if (item.doneHere) update(index, { doneHere: undefined, price: undefined });
    else update(index, { doneHere: true, price: investigationCharge(optionFor(item.name)) });
  };

  // Kept on today's visit as a hidden marker, so the order stops showing as pending from now on
  const dismissPending = (p: PendingInvestigation) =>
    onUpdate([...items, { name: p.name, orderedOn: p.orderedOn, dismissed: true }]);

  const recordResult = (p: PendingInvestigation) => {
    onUpdate([...items, { name: p.name, orderedOn: p.orderedOn, result: "" }]);
    setEditingResult(items.length);
  };

  // The dropdown is for searching; before anything is typed the chips below offer the common tests
  const typed = newItem.trim().toLowerCase();
  const filteredOptions = typed ? options.filter((o) => o.name.toLowerCase().includes(typed)) : [];

  // One-click chips for the first few tests; tests disappear once added
  // All of them, since the dropdown only opens once something is typed. Hidden while typing.
  // When the tests have groups (X-rays, Blood tests ...), a group button narrows the chips to it.
  const groupNames = Array.from(new Set(options.map((o) => o.group).filter((g): g is string => !!g)));
  const inGroup = group !== null && groupNames.includes(group);
  const quick = typed
    ? []
    : options.filter(
        (o) => (!inGroup || o.group === group) && !items.some((i) => !i.dismissed && i.name.toLowerCase() === o.name.toLowerCase())
      );

  const add = (rawName: string) => {
    const name = rawName.trim();
    setNewItem("");
    if (!name) return;
    const option = options.find((o) => o.name.toLowerCase() === name.toLowerCase());
    const finalName = option?.name ?? name;
    // A test only needs to be listed once; ordering a dismissed one again replaces the marker
    if (items.some((i) => !i.dismissed && i.name.toLowerCase() === finalName.toLowerCase())) return;
    onUpdate([...items.filter((i) => i.name.toLowerCase() !== finalName.toLowerCase()), { name: finalName }]);
  };

  const update = (index: number, patch: Partial<InvestigationItem>) =>
    onUpdate(items.map((item, i) => (i === index ? { ...item, ...patch } : item)));

  // Taking a test off the list can be undone for a few seconds
  const removeTest = (index: number) => {
    const item = items[index];
    remove(index);
    toast("info", `Removed ${item.name}`, {
      label: "Undo",
      onClick: () => {
        const now = latest.current;
        onUpdate([...now.slice(0, index), item, ...now.slice(index)]);
      },
    });
  };

  const remove = (index: number) => {
    onUpdate(items.filter((_, i) => i !== index));
    const shift = (e: number | null) => (e === null || e === index ? null : e > index ? e - 1 : e);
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
                <button
                  type="button"
                  onClick={() => dismissPending(p)}
                  className="btn-ghost btn-sm shrink-0 text-[11px] text-slate-500"
                  title="Stop showing this test as pending"
                >
                  Dismiss
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <ul className="space-y-1 mb-1">
        {items.map((item, i) => {
          if (item.dismissed)
            return (
              <li key={i} className="flex items-center gap-2 px-3 text-[11px] text-slate-400">
                <span className="min-w-0 flex-1 line-through">{item.name}</span>
                <span>dismissed, not printed</span>
                <button type="button" onClick={() => remove(i)} className="underline hover:text-slate-600 dark:hover:text-slate-200">
                  Undo
                </button>
              </li>
            );
          return (
            <li
              key={i}
              className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-[12px] text-slate-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-200"
            >
              <div className="flex items-center gap-2">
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
                    {item.doneHere && <Check size={11} aria-hidden className="mr-0.5 inline" />}
                    Done here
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
                <button
                  type="button"
                  onClick={() => removeTest(i)}
                  aria-label={`Remove ${item.name}`}
                  title="Remove"
                  className="btn-icon h-6 w-6 shrink-0 text-slate-400 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40"
                >
                  <X size={13} aria-hidden />
                </button>
              </div>
              {item.result?.trim() && editingResult !== i && (
                <p className="mt-1 whitespace-pre-wrap text-[11px] text-slate-600 dark:text-slate-300">
                  <span className="font-semibold text-slate-500">Result: </span>
                  {item.result}
                </p>
              )}
              {editingResult === i && (
                <div className="mt-2 space-y-1">
                  <textarea
                    rows={2}
                    autoFocus
                    value={item.result ?? ""}
                    onChange={(e) => update(i, { result: e.target.value })}
                    placeholder="Report / finding, e.g. Hb 10.2 g/dL or RBS 8.2 mmol/L"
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
        <Plus size={15} aria-hidden className="shrink-0 text-primary-600" />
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
          {/* The first 6, or the whole group once one is picked */}
          {(inGroup || allChips ? quick : quick.slice(0, 6)).map((o) => (
            <button key={o.name} type="button" onClick={() => add(o.name)} className="rx-chip">
              + {o.name}
            </button>
          ))}
          {!inGroup && quick.length > 6 && (
            <button type="button" onClick={() => setAllChips(!allChips)} className="rx-chip border-solid text-slate-500">
              {allChips ? "Fewer" : `${quick.length - 6} more`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
