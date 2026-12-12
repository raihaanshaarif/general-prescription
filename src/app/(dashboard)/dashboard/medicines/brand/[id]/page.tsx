import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AlertTriangle, ArrowLeft } from "lucide-react";
import { auth } from "@/lib/auth";
import { canWriteClinical } from "@/lib/access";
import { CLINICAL_FIELDS, brandFamily, drugById, priceNumber, relatedGenerics, sameGeneric } from "@/lib/medicine-db";
import { interactionsFor } from "@/lib/drug-interactions-server";
import { isLocalForm } from "@/lib/drug-interactions";
import { ReviewedInteractions } from "@/components/medicines/reviewed-interactions";
import { BrandTable, ClinicalInfo, GuideTabs, brandHref, companyHref, genericHref, priceText } from "@/components/medicines/medicine-parts";
import { RememberAndSave } from "@/components/medicines/guide-client";

const byPrice = <T extends { priceBdt: string; fullName: string }>(rows: T[]) =>
  [...rows].sort((a, b) => (priceNumber(a.priceBdt) ?? Infinity) - (priceNumber(b.priceBdt) ?? Infinity) || a.fullName.localeCompare(b.fullName));

/** One brand: its facts and cautions, the brands that can replace it by price, and what is related. */
export default async function BrandPage(props: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!canWriteClinical(session.user as any)) redirect("/dashboard");
  const drug = await drugById(Number((await props.params).id));
  if (!drug) notFound();

  const [sameStrength, family, related, reviewed] = await Promise.all([
    drug.genericName ? sameGeneric(drug.genericName, drug.strength, drug.dosageForm, 400) : Promise.resolve([]),
    brandFamily(drug),
    drug.genericName ? relatedGenerics(drug.genericName) : Promise.resolve([]),
    // A cream or eye drop is not absorbed enough for these to apply
    drug.genericName && !isLocalForm(drug.dosageForm) ? interactionsFor(drug.genericName) : Promise.resolve([]),
  ]);
  // Substitutes: the same generic, strength and form. Other forms of that strength are listed apart.
  const sameForm = (form: string) => form.trim().toLowerCase() === drug.dosageForm.trim().toLowerCase();
  const substitutes = byPrice(sameStrength.filter((r) => sameForm(r.dosageForm)));
  const otherForms = byPrice(sameStrength.filter((r) => !sameForm(r.dosageForm)));
  const myPrice = priceNumber(drug.priceBdt);
  const others = substitutes.filter((s) => s.id !== drug.id);
  const cheaper = myPrice != null ? others.filter((s) => (priceNumber(s.priceBdt) ?? Infinity) < myPrice).length : 0;

  const facts = [
    ["Strength", drug.strength],
    ["Form", drug.dosageForm],
    ["Unit price", priceText(drug.priceBdt)],
    ["Pack size", drug.packSize],
  ].filter(([, v]) => v.trim());
  // The cheapest eight, and this brand itself if it isn't among them
  const cheapest = substitutes.slice(0, 8);
  const topSubstitutes = cheapest.some((s) => s.id === drug.id) ? cheapest : [...cheapest, ...substitutes.filter((s) => s.id === drug.id)];
  // Contraindications and pregnancy are shown first, in "Check before prescribing"; the rest below
  const aboutFields = CLINICAL_FIELDS.filter(([key]) => key !== "contraIndications" && key !== "pregnancyLactation");
  const filled = aboutFields.filter(([key]) => String((drug as Record<string, unknown>)[key] ?? "").trim());
  const cautions = (
    [
      ["contraIndications", "Contraindications"],
      ["pregnancyLactation", "Pregnancy and lactation"],
    ] as const
  ).filter(([key]) => drug[key].trim());

  return (
    <div className="space-y-4">
      <GuideTabs view="none" />
      <div className="page-header">
        <div className="min-w-0">
          <Link href="/dashboard/medicines" className="mb-1 inline-flex items-center gap-1 text-[12px] text-slate-500 hover:underline">
            <ArrowLeft size={12} /> Medicine Guide
          </Link>
          <h1 className="page-title">{drug.fullName || drug.brandName}</h1>
          <p className="page-subtitle">
            {drug.genericName ? (
              <Link href={genericHref(drug.genericName)} className="font-semibold text-indigo-700 hover:underline dark:text-indigo-300">
                {drug.genericName}
              </Link>
            ) : (
              "No generic name in the file"
            )}
            {drug.manufacturer && (
              <>
                {" · "}
                <Link href={companyHref(drug.manufacturer)} className="hover:text-primary-700 hover:underline">
                  {drug.manufacturer}
                </Link>
              </>
            )}
          </p>
        </div>
        <RememberAndSave item={{ kind: "brand", id: drug.id, name: drug.fullName || drug.brandName, note: drug.genericName }} />
      </div>

      <div className="card">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 md:grid-cols-4">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt className="text-[11px] font-bold uppercase tracking-[0.07em] text-slate-500">{label}</dt>
              <dd className="mt-0.5 text-[15px] font-semibold text-slate-900 dark:text-slate-100">{value}</dd>
            </div>
          ))}
        </dl>
        {others.length > 0 && (
          <p className="mt-3 border-t border-slate-100 pt-3 text-[13px] text-slate-600 dark:border-slate-800 dark:text-slate-300">
            <a href="#substitutes" className="font-semibold text-primary-700 hover:underline dark:text-primary-300">
              {others.length} other brand{others.length === 1 ? "" : "s"}
            </a>{" "}
            of {drug.genericName} {drug.strength} {drug.dosageForm.toLowerCase()}
            {myPrice != null && (cheaper > 0 ? `, ${cheaper} of them cheaper` : ", none cheaper")}.
          </p>
        )}
        {drug.availableAs.trim() && (
          <p className="mt-2 text-[12.5px] text-slate-500">
            <span className="font-semibold text-slate-600 dark:text-slate-300">Available as:</span> {drug.availableAs.trim()}
          </p>
        )}
      </div>

      {cautions.length > 0 && (
        <div className="card border-amber-200 bg-amber-50/60 dark:border-amber-500/30 dark:bg-amber-500/5">
          <h2 className="mb-2 flex items-center gap-2 font-semibold text-amber-900 dark:text-amber-200">
            <AlertTriangle size={16} aria-hidden /> Check before prescribing
          </h2>
          <dl className="grid gap-x-8 gap-y-3 lg:grid-cols-2">
            {cautions.map(([key, label]) => (
              <div key={key}>
                <dt className="text-[11px] font-bold uppercase tracking-[0.07em] text-amber-800/80 dark:text-amber-300">{label}</dt>
                <dd className="mt-1 whitespace-pre-line text-[13.5px] leading-relaxed text-slate-800 dark:text-slate-200">{drug[key].trim()}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      <ReviewedInteractions items={reviewed} name={drug.genericName} />

      {substitutes.length > 1 && (
        <div id="substitutes" className="card scroll-mt-20 p-0">
          <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 pt-4">
            <h2 className="font-semibold text-slate-900 dark:text-slate-100">
              Substitutes <span className="font-normal text-slate-500">· same generic, strength and form, cheapest first</span>
            </h2>
            <Link href={genericHref(drug.genericName)} className="text-[13px] font-semibold text-primary-700 hover:underline dark:text-primary-300">
              Every strength of {drug.genericName}
            </Link>
          </div>
          <BrandTable rows={topSubstitutes} highlightId={drug.id} compareTo={myPrice} />
          {substitutes.length > topSubstitutes.length && (
            <details className="border-t border-slate-100 dark:border-slate-800">
              <summary className="cursor-pointer px-4 py-3 text-[13px] font-semibold text-primary-700 dark:text-primary-300">
                Show all {substitutes.length} brands
              </summary>
              <BrandTable rows={substitutes} highlightId={drug.id} compareTo={myPrice} />
            </details>
          )}
        </div>
      )}

      <div className="card">
        <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <h2 className="font-semibold text-slate-900 dark:text-slate-100">About this medicine</h2>
          <nav aria-label="Jump to" className="flex flex-wrap gap-1">
            {filled.map(([key, label]) => (
              <a key={key} href={`#info-${key}`} className="rounded-full border border-slate-200 px-2 py-0.5 text-[11.5px] text-slate-600 hover:border-primary-300 hover:text-primary-700 dark:border-slate-700 dark:text-slate-300">
                {label}
              </a>
            ))}
          </nav>
        </div>
        <ClinicalInfo info={drug} fields={aboutFields} />
      </div>

      {otherForms.length > 0 && (
        <details className="card p-0">
          <summary className="cursor-pointer px-4 py-3.5 font-semibold text-slate-900 dark:text-slate-100">
            Same generic and strength in other forms <span className="font-normal text-slate-500">· {otherForms.length}</span>
          </summary>
          <BrandTable rows={otherForms} />
        </details>
      )}

      {(family.length > 0 || related.length > 0) && (
        <div className="grid gap-4 lg:grid-cols-2">
          {family.length > 0 && (
            <div className="card">
              <h2 className="mb-2 font-semibold text-slate-900 dark:text-slate-100">{drug.brandName} in other strengths and forms</h2>
              <ul className="space-y-1.5 text-[13.5px]">
                {family.map((f) => (
                  <li key={f.id} className="flex items-baseline justify-between gap-3">
                    <Link href={brandHref(f.id)} className="font-medium text-primary-700 hover:underline dark:text-primary-300">
                      {f.fullName}
                    </Link>
                    <span className="whitespace-nowrap text-[12px] text-slate-500">{priceText(f.priceBdt)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {related.length > 0 && (
            <div className="card">
              <h2 className="mb-2 font-semibold text-slate-900 dark:text-slate-100">Related generics</h2>
              <p className="mb-2 text-[12px] text-slate-500">Combinations with {drug.genericName}, and its parts on their own.</p>
              <div className="flex flex-wrap gap-1.5">
                {related.map((g) => (
                  <Link key={g.name} href={genericHref(g.name)} className="rounded-full bg-indigo-50 px-2.5 py-1 text-[12.5px] font-semibold text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-500/10 dark:text-indigo-300">
                    {g.name} <span className="font-normal text-indigo-400">{g.brands}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
