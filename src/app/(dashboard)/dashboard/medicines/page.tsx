import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { canWriteClinical } from "@/lib/access";
import { GUIDE_PAGE, GUIDE_SCOPES, GUIDE_SORTS, currentImport, findDrugs, listCompanies, listForms, listGenerics, type GuideScope, type GuideSort } from "@/lib/medicine-db";
import { BrandTable, GuideTabs, LetterBar, Pager, companyHref, genericHref } from "@/components/medicines/medicine-parts";
import { GuideSearch, SavedAndRecent } from "@/components/medicines/guide-client";

/** Conditions a dentist looks up most: each searches the "used for" text. */
const COMMON_USES = ["Toothache", "Dental abscess", "Gingivitis", "Periodontitis", "Mouth ulcer", "Oral candidiasis", "Dental pain", "Dry socket", "Trigeminal neuralgia", "Anaerobic infection", "Fever", "Hyperacidity"];

type Params = { q?: string; scope?: string; form?: string; sort?: string; company?: string; view?: string; letter?: string; page?: string };

/** Medicine Guide: search, browse and compare the medicine database. Read-only. */
export default async function MedicineGuidePage(props: { searchParams: Promise<Params> }) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!canWriteClinical(session.user as any)) redirect("/dashboard");
  const sp = await props.searchParams;
  const q = (sp.q ?? "").trim().slice(0, 100);
  const scope = (GUIDE_SCOPES.some(([k]) => k === sp.scope) ? sp.scope : "all") as GuideScope;
  const sort = (GUIDE_SORTS.some(([k]) => k === sp.sort) ? sp.sort : "best") as GuideSort;
  const form = (sp.form ?? "").trim().slice(0, 80);
  const company = (sp.company ?? "").trim().slice(0, 120);
  const letter = (sp.letter ?? "").trim().slice(0, 1);
  const page = Math.max(1, parseInt(sp.page ?? "1") || 1);
  const view = sp.view === "brands" || sp.view === "generics" || sp.view === "companies" ? sp.view : "search";

  const [list, forms] = await Promise.all([currentImport(), listForms()]);
  const link = (changes: Record<string, string | number | undefined>) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries({ q, scope: scope === "all" ? "" : scope, form, sort: sort === "best" ? "" : sort, company, view: view === "search" ? "" : view, letter, ...changes })) {
      if (v !== undefined && v !== "") params.set(k, String(v));
    }
    return `/dashboard/medicines?${params.toString()}`;
  };

  const header = (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Medicine Guide</h1>
          <p className="page-subtitle">
            {list
              ? `${list.rowCount.toLocaleString("en-IN")} medicines. Find a brand or generic, read its doses and cautions, and compare brands and prices.`
              : "The medicine database has not been loaded yet."}
          </p>
        </div>
      </div>
      <GuideTabs view={view} />
    </>
  );
  if (!list) return <div className="space-y-4">{header}</div>;

  /* ─── Brands A to Z ─── */
  if (view === "brands") {
    const active = letter || "A";
    const { rows, total } = await findDrugs({ letter: active, form, sort: "name", page });
    return (
      <div className="space-y-4">
        {header}
        <div className="card space-y-3">
          <LetterBar base={`/dashboard/medicines?view=brands${form ? `&form=${encodeURIComponent(form)}` : ""}`} letter={active} />
          <form action="/dashboard/medicines" className="flex flex-wrap items-center gap-2 text-[12px] text-slate-500">
            <input type="hidden" name="view" value="brands" />
            <input type="hidden" name="letter" value={active} />
            <label className="flex items-center gap-1.5">
              Form
              <select name="form" defaultValue={form} className="form-input h-9 w-auto">
                <option value="">Any form</option>
                {forms.map((f) => (
                  <option key={f.name} value={f.name}>{f.name}</option>
                ))}
              </select>
            </label>
            <button type="submit" className="btn-secondary btn-sm">Show</button>
          </form>
        </div>
        <div className="card p-0">
          <h2 className="px-4 pt-4 font-semibold text-slate-900 dark:text-slate-100">
            {form ? `${form}: brands` : "Brands"} starting with {active.toUpperCase()} <span className="font-normal text-slate-500">· {total.toLocaleString("en-IN")}</span>
          </h2>
          {rows.length ? <BrandTable rows={rows} showGeneric /> : <p className="px-4 py-6 text-sm text-slate-500">No brands start with this letter.</p>}
          <Pager page={page} pages={Math.ceil(total / GUIDE_PAGE)} href={(p) => link({ letter: active, page: p })} />
        </div>
      </div>
    );
  }

  /* ─── Generics A to Z ─── */
  if (view === "generics") {
    const active = q ? "" : letter || "A";
    const { rows, total, size } = await listGenerics({ q, letter: active, page });
    return (
      <div className="space-y-4">
        {header}
        <div className="card space-y-3">
          <form action="/dashboard/medicines" className="flex gap-2">
            <input type="hidden" name="view" value="generics" />
            <input type="search" name="q" defaultValue={q} placeholder="Part of a generic name, e.g. cillin, azole, caine" className="form-input h-10 flex-1" aria-label="Find a generic" />
            <button type="submit" className="btn-primary">Find</button>
          </form>
          <LetterBar base="/dashboard/medicines?view=generics" letter={active} />
        </div>
        <div className="card p-0">
          <h2 className="px-4 pt-4 font-semibold text-slate-900 dark:text-slate-100">
            {q ? `Generics with "${q}"` : `Generics starting with ${active.toUpperCase()}`} <span className="font-normal text-slate-500">· {total.toLocaleString("en-IN")}</span>
          </h2>
          {rows.length === 0 ? (
            <p className="px-4 py-6 text-sm text-slate-500">No generic matches.</p>
          ) : (
            <div className="table-container border-0 shadow-none">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Generic</th>
                    <th className="text-right">Brands</th>
                    <th className="text-right">Companies</th>
                    <th className="text-right">Unit price range</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((g) => (
                    <tr key={g.name}>
                      <td>
                        <Link href={genericHref(g.name)} className="font-semibold text-indigo-700 hover:underline dark:text-indigo-300">{g.name}</Link>
                      </td>
                      <td className="text-right">{g.brands}</td>
                      <td className="text-right">{g.companies}</td>
                      <td className="whitespace-nowrap text-right text-slate-600 dark:text-slate-300">
                        {g.low == null ? "-" : g.low === g.high ? `৳${g.low}` : `৳${g.low} to ৳${g.high}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pager page={page} pages={Math.ceil(total / (size ?? 100))} href={(p) => link({ letter: active, page: p })} />
        </div>
      </div>
    );
  }

  /* ─── Companies ─── */
  if (view === "companies") {
    const companies = await listCompanies(q);
    return (
      <div className="space-y-4">
        {header}
        <form action="/dashboard/medicines" className="card flex gap-2">
          <input type="hidden" name="view" value="companies" />
          <input type="search" name="q" defaultValue={q} placeholder="Company name" className="form-input h-10 flex-1" aria-label="Find a company" />
          <button type="submit" className="btn-primary">Find</button>
        </form>
        <div className="card">
          <h2 className="mb-3 font-semibold text-slate-900 dark:text-slate-100">
            {companies.length} compan{companies.length === 1 ? "y" : "ies"} <span className="font-normal text-slate-500">· most brands first</span>
          </h2>
          <ul className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2 xl:grid-cols-3">
            {companies.map((c) => (
              <li key={c.name} className="flex items-baseline justify-between gap-3 border-b border-slate-100 py-1.5 text-[13.5px] dark:border-slate-800">
                <Link href={companyHref(c.name)} className="truncate font-medium text-primary-700 hover:underline dark:text-primary-300">{c.name}</Link>
                <span className="whitespace-nowrap text-[12px] text-slate-500">{c.brands.toLocaleString("en-IN")} brands · {c.generics} generics</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    );
  }

  /* ─── Search ─── */
  const searching = !!q || !!company;
  const { rows, total } = searching ? await findDrugs({ q, scope, form, company, sort, page }) : { rows: [], total: 0 };
  // The distinct generics on this page of results: one click to the generic's own page
  const generics = Array.from(new Set(rows.map((r) => r.genericName).filter(Boolean))).slice(0, 8);
  const scopeLabel = GUIDE_SCOPES.find(([k]) => k === scope)?.[1].toLowerCase();

  return (
    <div className="space-y-4">
      {header}
      <GuideSearch q={q} scope={scope} form={form} sort={sort} company={company} focus={!searching} scopes={GUIDE_SCOPES} sorts={GUIDE_SORTS} forms={forms} />

      {!searching && (
        <>
          <SavedAndRecent />
          <div className="card">
            <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.07em] text-slate-500">Find by what it is used for</p>
            <div className="flex flex-wrap gap-1.5">
              {COMMON_USES.map((use) => (
                <Link key={use} href={`/dashboard/medicines?scope=use&q=${encodeURIComponent(use)}`} className="rx-chip">
                  {use}
                </Link>
              ))}
            </div>
            <p className="mb-2 mt-4 text-[11px] font-bold uppercase tracking-[0.07em] text-slate-500">Browse by form</p>
            <div className="flex flex-wrap gap-1.5">
              {forms.slice(0, 14).map((f) => (
                <Link key={f.name} href={`/dashboard/medicines?view=brands&letter=A&form=${encodeURIComponent(f.name)}`} className="rx-chip">
                  {f.name}
                  <span className="ml-1 text-slate-400">{f.count.toLocaleString("en-IN")}</span>
                </Link>
              ))}
            </div>
            <ul className="mt-4 list-disc space-y-1 pl-5 text-[13px] text-slate-600 dark:text-slate-300">
              <li>Start typing: brands and generics appear at once. A misspelled name still finds the closest ones.</li>
              <li>&quot;Search in&quot; narrows the search to brand names, generics, companies or what a medicine is used for.</li>
              <li>On a brand&apos;s page, the substitutes are listed by price, cheapest first.</li>
            </ul>
          </div>
        </>
      )}

      {searching && (
        <div className="card p-0">
          <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 pt-4">
            <h2 className="font-semibold text-slate-900 dark:text-slate-100">
              {total === 0 ? "Nothing found" : `${total.toLocaleString("en-IN")} medicine${total === 1 ? "" : "s"}`}
              <span className="font-normal text-slate-500">
                {q ? ` for "${q}"` : ""}
                {scope !== "all" && q ? ` in ${scopeLabel}` : ""}
                {company ? ` from ${company}` : ""}
                {form ? ` · ${form}` : ""}
              </span>
            </h2>
            {(company || form || scope !== "all") && (
              <Link href={q ? `/dashboard/medicines?q=${encodeURIComponent(q)}` : "/dashboard/medicines"} className="text-[13px] font-semibold text-primary-700 hover:underline dark:text-primary-300">
                Clear filters
              </Link>
            )}
          </div>
          {generics.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 px-4 pt-2 text-[12px] text-slate-500">
              Generics here:
              {generics.map((g) => (
                <Link key={g} href={genericHref(g)} className="rounded-full bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-500/10 dark:text-indigo-300">
                  {g}
                </Link>
              ))}
            </div>
          )}
          {total === 0 ? (
            <p className="px-4 py-6 text-sm text-slate-500">
              Every word must appear in the {scope === "all" ? "brand, generic or company" : scopeLabel}. Try fewer words or part of the name
              {scope !== "use" && q ? (
                <>
                  , or{" "}
                  <Link href={link({ scope: "use", page: undefined })} className="font-semibold text-primary-700 hover:underline">
                    look for &quot;{q}&quot; in what medicines are used for
                  </Link>
                </>
              ) : null}
              .
            </p>
          ) : (
            <BrandTable rows={rows} showGeneric />
          )}
          <Pager page={page} pages={Math.ceil(total / GUIDE_PAGE)} href={(p) => link({ page: p })} />
        </div>
      )}
    </div>
  );
}
