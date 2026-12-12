import Link from "next/link";
import type { DrugListRow } from "@/lib/medicine-db";
import { priceNumber } from "@/lib/medicine-price";

export const genericHref = (name: string) => `/dashboard/medicines/generic?name=${encodeURIComponent(name)}`;
export const companyHref = (name: string) => `/dashboard/medicines?company=${encodeURIComponent(name)}`;
export const brandHref = (id: number) => `/dashboard/medicines/brand/${id}`;
export const priceText = (price: string) => (price.trim() ? (/^[\d.,\s]+$/.test(price.trim()) ? `৳${price.trim()}` : price.trim()) : "");

/** The four ways into the guide. */
export function GuideTabs({ view }: { view: "search" | "brands" | "generics" | "companies" | "none" }) {
  const tabs = [
    ["search", "Search", "/dashboard/medicines"],
    ["brands", "Brands A to Z", "/dashboard/medicines?view=brands"],
    ["generics", "Generics A to Z", "/dashboard/medicines?view=generics"],
    ["companies", "Companies", "/dashboard/medicines?view=companies"],
  ] as const;
  return (
    <nav aria-label="Medicine Guide" className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800 sm:w-fit">
      {tabs.map(([key, label, href]) => (
        <Link
          key={key}
          href={href}
          aria-current={view === key ? "page" : undefined}
          className={`rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${
            view === key ? "bg-white text-slate-900 shadow-soft dark:bg-slate-900 dark:text-slate-100" : "text-slate-600 hover:text-slate-900 dark:text-slate-400"
          }`}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}

/** A to Z (and # for the rest), as links. */
export function LetterBar({ base, letter }: { base: string; letter: string }) {
  return (
    <div className="flex flex-wrap gap-1" role="group" aria-label="First letter">
      {[..."ABCDEFGHIJKLMNOPQRSTUVWXYZ", "#"].map((l) => (
        <Link
          key={l}
          href={`${base}&letter=${encodeURIComponent(l)}`}
          aria-current={letter.toUpperCase() === l ? "true" : undefined}
          className={`flex h-8 w-8 items-center justify-center rounded-lg border text-[13px] font-semibold ${
            letter.toUpperCase() === l
              ? "border-primary-600 bg-primary-600 text-white"
              : "border-slate-200 bg-white text-slate-700 hover:border-primary-300 hover:text-primary-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          }`}
        >
          {l}
        </Link>
      ))}
    </div>
  );
}

/** Previous / next links for a long list. */
export function Pager({ page, pages, href }: { page: number; pages: number; href: (page: number) => string }) {
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 text-[13px] dark:border-slate-800">
      {page > 1 ? <Link href={href(page - 1)} className="btn-secondary btn-sm">Previous</Link> : <span />}
      <span className="text-slate-500">Page {page} of {pages}</span>
      {page < pages ? <Link href={href(page + 1)} className="btn-secondary btn-sm">Next</Link> : <span />}
    </div>
  );
}

/** Brands as a table. `showGeneric` adds the generic column (search results). */
export function BrandTable({
  rows,
  showGeneric = false,
  highlightId,
  compareTo,
}: {
  rows: DrugListRow[];
  showGeneric?: boolean;
  highlightId?: number;
  /** A unit price to compare each row with ("12% less") */
  compareTo?: number | null;
}) {
  const prices = rows.map((r) => priceNumber(r.priceBdt)).filter((p): p is number => p != null && p > 0);
  const lowest = compareTo != null && prices.length > 1 ? Math.min(...prices) : null;
  const versus = (price: string) => {
    const p = priceNumber(price);
    if (compareTo == null || compareTo <= 0 || p == null || p <= 0) return null;
    const pct = Math.round(((p - compareTo) / compareTo) * 100);
    if (pct === 0) return null;
    return <div className={`text-[11px] font-semibold ${pct < 0 ? "text-emerald-700 dark:text-emerald-300" : "text-rose-700 dark:text-rose-300"}`}>{Math.abs(pct)}% {pct < 0 ? "less" : "more"}</div>;
  };
  return (
    <div className="table-container border-0 shadow-none">
      <table className="data-table">
        <thead>
          <tr>
            <th>Brand</th>
            {showGeneric && <th>Generic</th>}
            <th>Strength</th>
            <th>Form</th>
            <th>Company</th>
            <th className="text-right">Price</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className={r.id === highlightId ? "bg-primary-50/70 dark:bg-primary-500/10" : ""}>
              <td>
                <Link href={brandHref(r.id)} className="font-semibold text-primary-700 hover:underline dark:text-primary-300">
                  {r.brandName}
                </Link>
                {r.id === highlightId && <span className="badge badge-neutral ml-2">This one</span>}
              </td>
              {showGeneric && (
                <td>
                  {r.genericName ? (
                    <Link href={genericHref(r.genericName)} className="text-indigo-700 hover:underline dark:text-indigo-300">
                      {r.genericName}
                    </Link>
                  ) : (
                    "-"
                  )}
                </td>
              )}
              <td className="whitespace-nowrap">{r.strength || "-"}</td>
              <td>{r.dosageForm || "-"}</td>
              <td>
                {r.manufacturer ? (
                  <Link href={companyHref(r.manufacturer)} className="text-slate-600 hover:text-primary-700 hover:underline dark:text-slate-300">
                    {r.manufacturer}
                  </Link>
                ) : (
                  "-"
                )}
              </td>
              <td className="whitespace-nowrap text-right">
                {priceText(r.priceBdt) || "-"}
                {lowest != null && priceNumber(r.priceBdt) === lowest && <span className="badge badge-completed ml-1.5">Lowest</span>}
                {r.id !== highlightId && versus(r.priceBdt)}
                {r.packSize && <div className="text-[11px] text-slate-400">{r.packSize}</div>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The drug's description: one block per field that has text. */
export function ClinicalInfo({ info, fields }: { info: Record<string, unknown>; fields: readonly (readonly [string, string])[] }) {
  const filled = fields.filter(([key]) => String(info[key] ?? "").trim());
  if (!filled.length) return <p className="text-sm text-slate-400">The file has no description for this medicine.</p>;
  return (
    <dl className="grid gap-x-8 gap-y-4 lg:grid-cols-2">
      {filled.map(([key, label]) => (
        <div key={key} id={`info-${key}`} className={`scroll-mt-20 ${String(info[key]).length > 400 ? "lg:col-span-2" : ""}`}>
          <dt className="text-[11px] font-bold uppercase tracking-[0.07em] text-slate-500">{label}</dt>
          <dd className="mt-1 whitespace-pre-line text-[13.5px] leading-relaxed text-slate-800 dark:text-slate-200">{String(info[key]).trim()}</dd>
        </div>
      ))}
    </dl>
  );
}
