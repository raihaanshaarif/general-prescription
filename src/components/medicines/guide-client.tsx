"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Clock, Search, Star } from "lucide-react";
import { loadMedicineIndex } from "@/lib/medicine-index-client";
import { searchIndex, type MedicineIndex } from "@/lib/medicine-index";

const genericHref = (name: string) => `/dashboard/medicines/generic?name=${encodeURIComponent(name)}`;
const brandHref = (id: number) => `/dashboard/medicines/brand/${id}`;

/* ─── What this browser remembers: medicines opened lately, and the ones starred ─── */
export type Remembered = { kind: "brand" | "generic"; id?: number; name: string; note?: string };
const KEYS = { recent: "medicine-guide-recent", saved: "medicine-guide-saved" } as const;
const same = (a: Remembered, b: Remembered) => a.kind === b.kind && (a.kind === "brand" ? a.id === b.id : a.name.toLowerCase() === b.name.toLowerCase());
function read(key: string): Remembered[] {
  try {
    const list = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    return Array.isArray(list) ? list.filter((x) => x && typeof x.name === "string") : [];
  } catch {
    return [];
  }
}
function write(key: string, list: Remembered[]) {
  try {
    window.localStorage.setItem(key, JSON.stringify(list));
    window.dispatchEvent(new Event("medicine-guide-memory"));
  } catch {
    /* private mode: nothing is remembered */
  }
}
function useMemory(key: string) {
  const [list, setList] = useState<Remembered[]>([]);
  useEffect(() => {
    const sync = () => setList(read(key));
    sync();
    window.addEventListener("medicine-guide-memory", sync);
    return () => window.removeEventListener("medicine-guide-memory", sync);
  }, [key]);
  return list;
}
const hrefOf = (m: Remembered) => (m.kind === "brand" && m.id ? brandHref(m.id) : genericHref(m.name));

/** On a brand or generic page: notes the visit (latest 12) and offers the star. */
export function RememberAndSave({ item }: { item: Remembered }) {
  const saved = useMemory(KEYS.saved);
  const isSaved = saved.some((s) => same(s, item));
  useEffect(() => {
    write(KEYS.recent, [item, ...read(KEYS.recent).filter((r) => !same(r, item))].slice(0, 12));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.kind, item.id, item.name]);
  return (
    <button
      type="button"
      aria-pressed={isSaved}
      onClick={() => write(KEYS.saved, isSaved ? saved.filter((s) => !same(s, item)) : [item, ...saved].slice(0, 60))}
      className={isSaved ? "btn border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100" : "btn-secondary"}
      title="Saved medicines show on the Medicine Guide's first page, in this browser"
    >
      <Star size={15} aria-hidden className={isSaved ? "fill-amber-400 text-amber-500" : ""} />
      {isSaved ? "Saved" : "Save"}
    </button>
  );
}

/** On the guide's first page: saved and recently opened medicines, one click away. */
export function SavedAndRecent() {
  const saved = useMemory(KEYS.saved);
  const recent = useMemory(KEYS.recent);
  if (!saved.length && !recent.length) return null;
  const row = (title: string, icon: React.ReactNode, list: Remembered[], clear?: () => void) =>
    list.length > 0 && (
      <div>
        <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.07em] text-slate-500">
          {icon}
          {title}
          {clear && (
            <button type="button" onClick={clear} className="ml-1 font-medium normal-case tracking-normal text-slate-400 hover:text-slate-700 hover:underline">
              clear
            </button>
          )}
        </p>
        <div className="flex flex-wrap gap-1.5">
          {list.map((m) => (
            <Link
              key={`${m.kind}-${m.id ?? m.name}`}
              href={hrefOf(m)}
              className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[12.5px] text-slate-800 hover:border-primary-300 hover:text-primary-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              {m.name}
              {m.note && <span className="ml-1 text-slate-400">{m.note}</span>}
            </Link>
          ))}
        </div>
      </div>
    );
  return (
    <div className="card space-y-3">
      {row("Saved", <Star size={12} aria-hidden />, saved)}
      {row("Opened lately", <Clock size={12} aria-hidden />, recent, () => write(KEYS.recent, []))}
    </div>
  );
}

/* ─── The search box: suggestions as you type, from the list already in the browser ─── */

/** How many single-letter edits turn a into b (stops counting past `max`). */
function editDistance(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      best = Math.min(best, row[j]);
    }
    if (best > max) return max + 1;
    prev = row;
  }
  return prev[b.length];
}

type Suggestion = { key: string; href: string; title: string; note: string; kind: "Generic" | "Brand" | "Did you mean" };

function suggest(index: MedicineIndex, text: string): Suggestion[] {
  const q = text.trim().toLowerCase();
  if (q.length < 2) return [];
  const words = q.split(/\s+/);
  const out: Suggestion[] = [];
  // Generics whose name has every word, those starting with the first word first
  const generics = new Map<string, { name: string; brands: number }>();
  for (const e of index.entries) {
    if (!e.generic || !words.every((w) => e.generic.includes(w))) continue;
    const g = generics.get(e.generic);
    if (g) g.brands++;
    else generics.set(e.generic, { name: e.genericName, brands: 1 });
  }
  const topGenerics = Array.from(generics.values()).sort(
    (a, b) => Number(b.name.toLowerCase().startsWith(words[0])) - Number(a.name.toLowerCase().startsWith(words[0])) || b.brands - a.brands
  );
  for (const g of topGenerics.slice(0, 4)) out.push({ key: `g-${g.name}`, href: genericHref(g.name), title: g.name, note: `${g.brands} brand${g.brands === 1 ? "" : "s"}`, kind: "Generic" });
  for (const b of searchIndex(index, q, 8)) {
    out.push({ key: `b-${b.id}`, href: brandHref(b.id), title: b.fullName, note: [b.genericName, b.manufacturer].filter(Boolean).join(" · "), kind: "Brand" });
  }
  if (out.length) return out;

  // Nothing matched: the closest names to a (probably misspelled) single word
  if (words.length === 1 && q.length >= 4) {
    const max = q.length <= 5 ? 1 : 2;
    const seen = new Set<string>();
    const near: { title: string; href: string; d: number; note: string }[] = [];
    for (const e of index.entries) {
      for (const [name, href, note] of [
        [e.fullName.split(" ")[0], brandHref(e.id), "brand"],
        [e.genericName, genericHref(e.genericName), "generic"],
      ] as const) {
        const k = name.toLowerCase();
        if (!k || seen.has(k)) continue;
        seen.add(k);
        const d = editDistance(q, k.slice(0, q.length + max), max);
        if (d <= max) near.push({ title: name, href: note === "brand" ? `/dashboard/medicines?q=${encodeURIComponent(name)}` : href, d, note });
      }
    }
    near.sort((a, b) => a.d - b.d || a.title.length - b.title.length);
    return near.slice(0, 6).map((n) => ({ key: `n-${n.note}-${n.title}`, href: n.href, title: n.title, note: n.note, kind: "Did you mean" as const }));
  }
  return [];
}

export function GuideSearch({
  q = "",
  scope = "all",
  form = "",
  sort = "best",
  company = "",
  focus = false,
  scopes,
  sorts,
  forms,
}: {
  q?: string;
  scope?: string;
  form?: string;
  sort?: string;
  company?: string;
  focus?: boolean;
  scopes: readonly (readonly [string, string])[];
  sorts: readonly (readonly [string, string])[];
  forms: { name: string; count: number }[];
}) {
  const router = useRouter();
  const [text, setText] = useState(q);
  const [index, setIndex] = useState<MedicineIndex | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => setText(q), [q]);
  const load = () => {
    if (!index) loadMedicineIndex().then(setIndex);
  };
  const list = useMemo(() => (index && open ? suggest(index, text) : []), [index, open, text]);
  useEffect(() => setActive(-1), [text]);

  const select = "form-input h-10 w-auto min-w-0 flex-1 sm:flex-none";
  return (
    <form ref={formRef} action="/dashboard/medicines" className="card space-y-2.5" onSubmit={() => setOpen(false)}>
      <div className="relative flex flex-col gap-2 sm:flex-row">
        <label className="flex h-11 flex-1 items-center gap-2 rounded-xl border border-[#D5E2E2] bg-white px-3.5 focus-within:border-primary-500 focus-within:ring-[3px] focus-within:ring-primary-500/15 dark:border-slate-700 dark:bg-slate-900">
          <Search size={17} aria-hidden className="text-slate-400" />
          <span className="sr-only">Search medicines</span>
          <input
            type="search"
            name="q"
            value={text}
            autoFocus={focus}
            autoComplete="off"
            role="combobox"
            aria-expanded={list.length > 0}
            aria-controls="guide-suggestions"
            onFocus={() => {
              load();
              setOpen(true);
            }}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            onChange={(e) => {
              setText(e.target.value);
              setOpen(true);
              load();
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown" && list.length) {
                e.preventDefault();
                setActive((a) => (a + 1) % list.length);
              } else if (e.key === "ArrowUp" && list.length) {
                e.preventDefault();
                setActive((a) => (a <= 0 ? list.length - 1 : a - 1));
              } else if (e.key === "Enter" && active >= 0 && list[active]) {
                e.preventDefault();
                setOpen(false);
                router.push(list[active].href);
              } else if (e.key === "Escape") setOpen(false);
            }}
            placeholder="Type a brand, generic or company: napa 500, amoxicillin, square"
            className="flex-1 border-none bg-transparent text-[15px] outline-none placeholder:text-slate-400 focus:ring-0"
          />
        </label>
        <button type="submit" className="btn-primary h-11 px-6">
          Search
        </button>
        {list.length > 0 && (
          <ul id="guide-suggestions" role="listbox" className="absolute left-0 right-0 top-[calc(100%+4px)] z-20 max-h-[420px] overflow-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg sm:right-[104px] dark:border-slate-700 dark:bg-slate-900">
            {list.map((s, i) => (
              <li key={s.key} role="option" aria-selected={i === active}>
                <Link
                  href={s.href}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setOpen(false)}
                  className={`flex items-center gap-2.5 px-3.5 py-2 text-[13.5px] ${i === active ? "bg-primary-50 dark:bg-primary-500/10" : "hover:bg-slate-50 dark:hover:bg-slate-800"}`}
                >
                  <span
                    className={`w-[92px] flex-none whitespace-nowrap rounded px-1.5 py-0.5 text-center text-[10px] font-bold uppercase tracking-wide ${
                      s.kind === "Generic" ? "bg-indigo-50 text-indigo-700" : s.kind === "Brand" ? "bg-primary-50 text-primary-800" : "bg-amber-50 text-amber-800"
                    }`}
                  >
                    {s.kind}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-semibold text-slate-900 dark:text-slate-100">{s.title}</span>
                  <span className="hidden max-w-[45%] truncate text-[12px] text-slate-500 sm:block">{s.note}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-[12px] text-slate-500">
        <label className="flex flex-1 items-center gap-1.5 sm:flex-none">
          Search in
          <select name="scope" defaultValue={scope} className={select} onChange={() => text.trim() && formRef.current?.requestSubmit()}>
            {scopes.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-1 items-center gap-1.5 sm:flex-none">
          Form
          <select name="form" defaultValue={form} className={select} onChange={() => (text.trim() || company) && formRef.current?.requestSubmit()}>
            <option value="">Any form</option>
            {forms.map((f) => (
              <option key={f.name} value={f.name}>
                {f.name} ({f.count.toLocaleString("en-IN")})
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-1 items-center gap-1.5 sm:flex-none">
          Sort
          <select name="sort" defaultValue={sort} className={select} onChange={() => (text.trim() || company) && formRef.current?.requestSubmit()}>
            {sorts.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {company && <input type="hidden" name="company" value={company} />}
      </div>
    </form>
  );
}
