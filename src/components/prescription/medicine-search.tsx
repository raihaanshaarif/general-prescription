"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { loadMedicineIndex } from "@/lib/medicine-index-client";
import { sameGenericInIndex, searchIndex, type MedicineIndex } from "@/lib/medicine-index";

type Drug = { id: number; fullName: string; genericName: string; strength: string; dosageForm: string; manufacturer: string };
type Item = { key: string; value: string; drug?: Drug };

/** How a database medicine is written on the prescription: its full name only (the generic shows in the search list, not on paper). */
const written = (d: Drug) => d.fullName;

/**
 * The medicine name box of the prescription editor. As the doctor types it offers the clinic's
 * own medicines and the shared medicine database; "Same generic" lists every brand of a result's
 * generic. Anything typed that is in neither list is still accepted.
 */
export function MedicineSearch({
  value,
  onChange,
  onCommit,
  ownOptions,
  className,
}: {
  value: string;
  onChange: (name: string) => void;
  onCommit: () => void;
  ownOptions: string[];
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [drugs, setDrugs] = useState<Drug[]>([]);
  const [generic, setGeneric] = useState("");
  const [active, setActive] = useState(-1);
  const box = useRef<HTMLDivElement>(null);
  // The list is placed on the page itself (fixed), because the medicine table scrolls sideways
  // and would cut off anything hanging below it
  const [place, setPlace] = useState<{ top: number; left: number; maxHeight: number } | null>(null);
  useEffect(() => {
    if (!open) return;
    const measure = () => {
      const r = box.current?.getBoundingClientRect();
      if (r) setPlace({ top: r.bottom + 4, left: Math.max(8, Math.min(r.left, window.innerWidth - 560)), maxHeight: Math.max(160, Math.min(320, window.innerHeight - r.bottom - 16)) });
    };
    measure();
    window.addEventListener("scroll", measure, true);
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("scroll", measure, true);
      window.removeEventListener("resize", measure);
    };
  }, [open]);
  const q = value.trim();

  // The medicine list lives in this browser (loaded when the box is first used), so typing asks
  // the server nothing. Until it has loaded, or if it can't, the server is asked instead.
  const [index, setIndex] = useState<MedicineIndex | null>(null);
  useEffect(() => {
    if (open && !index) loadMedicineIndex().then((i) => i && setIndex(i));
  }, [open, index]);

  useEffect(() => {
    if (!open || generic) return;
    if (q.length < 2) return setDrugs([]);
    if (index) return setDrugs(searchIndex(index, q, 12));
    let stale = false;
    const t = setTimeout(async () => {
      const r = await fetch(`/api/medicine-db?q=${encodeURIComponent(q)}&take=12`).catch(() => null);
      if (!stale && r?.ok) setDrugs(await r.json());
    }, 250);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [q, open, generic, index]);

  useEffect(() => {
    const away = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, []);

  const own = useMemo(() => {
    if (generic || !q) return [];
    const words = q.toLowerCase().split(/\s+/);
    return ownOptions.filter((o) => words.every((w) => o.toLowerCase().includes(w))).slice(0, 6);
  }, [ownOptions, q, generic]);
  const items: Item[] = [...own.map((o) => ({ key: `own:${o}`, value: o })), ...drugs.map((d) => ({ key: `db:${d.id}`, value: written(d), drug: d }))];

  const pick = (item: Item) => {
    onChange(item.value);
    setOpen(false);
    setGeneric("");
    setActive(-1);
    // On to the dose
    (document.querySelector('input[aria-label="Dose"]') as HTMLInputElement | null)?.focus();
  };
  // The brands that can stand in for this one: same generic and same strength
  const showGeneric = async (d: Drug) => {
    setGeneric([d.genericName, d.strength].filter(Boolean).join(" "));
    setActive(-1);
    if (index) return setDrugs(sameGenericInIndex(index, d));
    const r = await fetch(`/api/medicine-db?${new URLSearchParams({ generic: d.genericName, strength: d.strength, form: d.dosageForm })}`).catch(() => null);
    if (r?.ok) setDrugs(await r.json());
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" && items.length) {
      e.preventDefault();
      setOpen(true);
      setActive((a) => (a + 1) % items.length);
    } else if (e.key === "ArrowUp" && items.length) {
      e.preventDefault();
      setActive((a) => (a <= 0 ? items.length - 1 : a - 1));
    } else if (e.key === "Escape") {
      setOpen(false);
      setGeneric("");
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (open && active >= 0 && items[active]) pick(items[active]);
      else {
        setOpen(false);
        onCommit();
      }
    }
  };

  return (
    <div ref={box} className="relative">
      <input
        id="rx-medicine-search"
        type="text"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setGeneric("");
          setActive(-1);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        placeholder="Search medicine…"
        title="Press / to jump here"
        aria-label="Medicine name"
        role="combobox"
        aria-expanded={open && items.length > 0}
        aria-controls="rx-medicine-results"
        autoComplete="off"
        className={className}
      />
      {open && place && items.length > 0 && (
        <ul id="rx-medicine-results" role="listbox" style={{ top: place.top, left: place.left, maxHeight: place.maxHeight }} className="fixed z-50 w-[min(34rem,calc(100vw-16px))] overflow-y-auto rounded-md border border-slate-200 bg-white py-1 text-[12.5px] shadow-popover dark:border-slate-700 dark:bg-slate-900">
          {generic && (
            <li className="flex items-center justify-between px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              All brands of {generic} ({drugs.length})
              <button type="button" className="font-normal normal-case text-primary-700 hover:underline dark:text-primary-300" onMouseDown={(e) => e.preventDefault()} onClick={() => { setGeneric(""); setDrugs([]); }}>
                back to search
              </button>
            </li>
          )}
          {items.map((item, i) => (
            <li
              key={item.key}
              role="option"
              aria-selected={i === active}
              className={clsx("flex cursor-pointer items-center gap-2 px-3 py-1.5", i === active ? "bg-primary-50 dark:bg-slate-800" : "hover:bg-slate-50 dark:hover:bg-slate-800/60")}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(item)}
            >
              {item.drug ? (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="font-medium text-slate-900 dark:text-slate-100">{item.drug.fullName}</span>
                    <span className="block truncate text-[11px] text-slate-500">
                      {item.drug.genericName} · {item.drug.manufacturer}
                    </span>
                  </span>
                  {!generic && (
                    <button
                      type="button"
                      className="shrink-0 rounded border border-slate-200 px-1.5 py-0.5 text-[11px] text-slate-600 hover:border-primary-300 hover:text-primary-700 dark:border-slate-700 dark:text-slate-300"
                      title={`Other brands of ${[item.drug.genericName, item.drug.strength].filter(Boolean).join(" ")}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        showGeneric(item.drug!);
                      }}
                    >
                      Same generic
                    </button>
                  )}
                </>
              ) : (
                <>
                  <span className="min-w-0 flex-1 truncate text-slate-900 dark:text-slate-100">{item.value}</span>
                  <span className="shrink-0 text-[11px] text-slate-400">your list</span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
