import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { auth } from "@/lib/auth";
import { canWriteClinical } from "@/lib/access";
import { CLINICAL_FIELDS, genericOverview, priceNumber, relatedGenerics, type DrugListRow } from "@/lib/medicine-db";
import { interactionsFor } from "@/lib/drug-interactions-server";
import { ReviewedInteractions } from "@/components/medicines/reviewed-interactions";
import { BrandTable, ClinicalInfo, GuideTabs, brandHref, genericHref, priceText } from "@/components/medicines/medicine-parts";
import { RememberAndSave } from "@/components/medicines/guide-client";

const priceOf = (r: DrugListRow) => priceNumber(r.priceBdt) ?? Infinity;

/** One generic: the drug's description, and every brand of it by strength and form, cheapest first. */
export default async function GenericPage(props: { searchParams: Promise<{ name?: string; form?: string }> }) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!canWriteClinical(session.user as any)) redirect("/dashboard");
  const sp = await props.searchParams;
  const generic = await genericOverview(sp.name ?? "");
  if (!generic) notFound();
  const [related, reviewed] = await Promise.all([relatedGenerics(generic.name), interactionsFor(generic.name)]);

  // Forms as a filter; then "500mg · Tablet" groups, the ones with most brands first
  const formCounts = new Map<string, number>();
  for (const b of generic.brands) if (b.dosageForm) formCounts.set(b.dosageForm, (formCounts.get(b.dosageForm) ?? 0) + 1);
  const forms = Array.from(formCounts.entries()).sort((a, b) => b[1] - a[1]);
  const form = forms.find(([f]) => f.toLowerCase() === (sp.form ?? "").trim().toLowerCase())?.[0] ?? "";
  const shown = form ? generic.brands.filter((b) => b.dosageForm === form) : generic.brands;

  const groups = new Map<string, DrugListRow[]>();
  for (const b of shown) {
    const key = [b.strength, b.dosageForm].filter(Boolean).join(" · ") || "Other";
    groups.set(key, [...(groups.get(key) ?? []), b]);
  }
  const ordered = Array.from(groups.entries())
    .map(([key, rows]) => [key, [...rows].sort((a, b) => priceOf(a) - priceOf(b) || a.fullName.localeCompare(b.fullName))] as const)
    .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  const companies = new Set(generic.brands.map((b) => b.manufacturer).filter(Boolean)).size;
  const base = genericHref(generic.name);

  return (
    <div className="space-y-4">
      <GuideTabs view="none" />
      <div className="page-header">
        <div className="min-w-0">
          <Link href="/dashboard/medicines?view=generics" className="mb-1 inline-flex items-center gap-1 text-[12px] text-slate-500 hover:underline">
            <ArrowLeft size={12} /> Generics
          </Link>
          <h1 className="page-title">{generic.name}</h1>
          <p className="page-subtitle">
            Generic · {generic.brands.length} brand{generic.brands.length === 1 ? "" : "s"} from {companies} compan{companies === 1 ? "y" : "ies"}
          </p>
        </div>
        <RememberAndSave item={{ kind: "generic", name: generic.name, note: `${generic.brands.length} brands` }} />
      </div>

      {related.length > 0 && (
        <div className="card">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.07em] text-slate-500">Related generics</p>
          <div className="flex flex-wrap gap-1.5">
            {related.map((g) => (
              <Link key={g.name} href={genericHref(g.name)} className="rounded-full bg-indigo-50 px-2.5 py-1 text-[12.5px] font-semibold text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-500/10 dark:text-indigo-300">
                {g.name} <span className="font-normal text-indigo-400">{g.brands}</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      <ReviewedInteractions items={reviewed} name={generic.name} />

      {generic.info && (
        <details className="card" open>
          <summary className="cursor-pointer font-semibold text-slate-900 dark:text-slate-100">About {generic.name}</summary>
          <div className="mt-3">
            <ClinicalInfo info={generic.info} fields={CLINICAL_FIELDS} />
            <p className="mt-3 text-[11px] text-slate-400">
              Taken from the entry for{" "}
              <Link href={brandHref(generic.info.id)} className="hover:underline">
                {generic.info.fullName || generic.info.brandName}
              </Link>
              .
            </p>
          </div>
        </details>
      )}

      <div className="card space-y-2.5">
        <h2 className="font-semibold text-slate-900 dark:text-slate-100">Brands</h2>
        {forms.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-slate-500" role="group" aria-label="Form">
            Form:
            {[["", generic.brands.length] as const, ...forms].map(([f, n]) => (
              <Link
                key={f || "all"}
                href={f ? `${base}&form=${encodeURIComponent(f)}` : base}
                aria-current={form === f ? "true" : undefined}
                className={`rounded-full border px-2.5 py-1 text-[12px] font-medium ${
                  form === f ? "border-primary-600 bg-primary-600 text-white" : "border-slate-200 bg-white text-slate-700 hover:border-primary-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                }`}
              >
                {f || "All"} <span className={form === f ? "text-white/80" : "text-slate-400"}>{n}</span>
              </Link>
            ))}
          </div>
        )}
        {ordered.length > 1 && (
          <div className="table-container">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Strength and form</th>
                  <th className="text-right">Brands</th>
                  <th>Cheapest</th>
                  <th className="text-right">Unit price range</th>
                </tr>
              </thead>
              <tbody>
                {ordered.map(([key, rows], i) => {
                  const priced = rows.filter((r) => priceNumber(r.priceBdt) != null);
                  return (
                    <tr key={key}>
                      <td>
                        <a href={`#g${i}`} className="font-semibold text-primary-700 hover:underline dark:text-primary-300">{key}</a>
                      </td>
                      <td className="text-right">{rows.length}</td>
                      <td>{priced[0] ? <Link href={brandHref(priced[0].id)} className="hover:underline">{priced[0].brandName} <span className="text-slate-400">· {priced[0].manufacturer}</span></Link> : "-"}</td>
                      <td className="whitespace-nowrap text-right">
                        {priced.length === 0 ? "-" : priced.length === 1 || priceOf(priced[0]) === priceOf(priced[priced.length - 1]) ? priceText(priced[0].priceBdt) : `${priceText(priced[0].priceBdt)} to ${priceText(priced[priced.length - 1].priceBdt)}`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {ordered.map(([key, rows], i) => (
        // The three largest groups start open; the rest open on a click, to keep the page short
        <details key={key} id={`g${i}`} open={i < 3 || ordered.length <= 4} className="card scroll-mt-20 p-0">
          <summary className="cursor-pointer px-4 py-3.5 font-semibold text-slate-900 dark:text-slate-100">
            {key} <span className="font-normal text-slate-500">· {rows.length} brand{rows.length === 1 ? "" : "s"}, cheapest first</span>
          </summary>
          <BrandTable rows={rows} compareTo={rows.length > 1 ? priceNumber(rows[0].priceBdt) : null} highlightId={-1} />
        </details>
      ))}
    </div>
  );
}
