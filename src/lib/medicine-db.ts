import { createReadStream, promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createGunzip } from "node:zlib";
import { Prisma } from "@prisma/client";
import { rawPrisma } from "@/lib/db";
import { CsvReader } from "@/lib/csv-stream";

/**
 * The medicine database: the imported file's rows, shared by every clinic and read-only to them.
 * Only the super admin imports it. Each import replaces the whole list; the old list stays in use
 * until the new one has loaded completely, so a failed import changes nothing.
 * Prescriptions keep their own copy of a medicine's name, so replacing the list never changes them.
 */

/** The file's columns, in order, and the field each one fills. The header must match exactly. */
export const FILE_COLUMNS = [
  ["brand_name", "brandName"],
  ["full_name", "fullName"],
  ["generic_name", "genericName"],
  ["strength", "strength"],
  ["dosage_form", "dosageForm"],
  ["manufacturer", "manufacturer"],
  ["price_bdt", "priceBdt"],
  ["pack_size", "packSize"],
  ["Indications", "indications"],
  ["Adult Dose", "adultDose"],
  ["Child Dose", "childDose"],
  ["Renal Dose", "renalDose"],
  ["Administration", "administration"],
  ["Contra Indications", "contraIndications"],
  ["Precautions", "precautions"],
  ["Pregnancy-Lactation", "pregnancyLactation"],
  ["Interactions", "interactions"],
  ["Adverse Effects", "adverseEffects"],
  ["Mechanism of Action", "mechanismOfAction"],
  ["Note", "note"],
  ["available_as", "availableAs"],
] as const;
export type DrugField = (typeof FILE_COLUMNS)[number][1];

export const uploadPath = (importId: number) => join(tmpdir(), `medicine-import-${importId}.csv.gz`);

/** The import everyone sees: the newest one that finished. */
export async function currentImport() {
  return rawPrisma.drugImport.findFirst({ where: { status: "done" }, orderBy: { id: "desc" } });
}

const BATCH = 500;

/**
 * Load an uploaded file (gzipped CSV at uploadPath) as import `importId`. Rows go in beside the
 * current list; when all are in, this import becomes the current one and older rows are removed.
 */
export async function runImport(importId: number) {
  const path = uploadPath(importId);
  let count = 0;
  try {
    const reader = new CsvReader();
    const decoder = new TextDecoder("utf-8");
    let header: string[] | null = null;
    let batch: Prisma.DrugBrandCreateManyInput[] = [];
    const flush = async () => {
      if (!batch.length) return;
      await rawPrisma.drugBrand.createMany({ data: batch });
      count += batch.length;
      batch = [];
      await rawPrisma.drugImport.update({ where: { id: importId }, data: { rowCount: count } });
    };
    const take = async (rows: string[][]) => {
      for (const cells of rows) {
        if (!header) {
          header = cells.map((c) => c.trim());
          const expected = FILE_COLUMNS.map((c) => c[0]);
          if (header.length !== expected.length || expected.some((name, i) => header![i] !== name)) {
            throw new ImportError(`The file's columns are not the expected ones. Expected: ${expected.join(", ")}`);
          }
          continue;
        }
        if (cells.length === 1 && cells[0].trim() === "") continue; // blank line
        if (cells.length !== FILE_COLUMNS.length) {
          throw new ImportError(`Row ${count + batch.length + 2} has ${cells.length} columns, not ${FILE_COLUMNS.length}`);
        }
        const row = { importId } as Record<string, unknown>;
        // Stored as given; only a NUL character is dropped, which the database cannot hold
        FILE_COLUMNS.forEach(([, field], i) => (row[field] = cells[i].includes("\u0000") ? cells[i].replaceAll("\u0000", "") : cells[i]));
        if (!String(row.brandName).trim() || !String(row.genericName).trim()) {
          throw new ImportError(`Row ${count + batch.length + 2} has no brand or generic name`);
        }
        batch.push(row as Prisma.DrugBrandCreateManyInput);
        if (batch.length >= BATCH) await flush();
      }
    };
    for await (const chunk of createReadStream(path).pipe(createGunzip())) {
      await take(reader.feed(decoder.decode(chunk as Buffer, { stream: true })));
    }
    await take(reader.feed(decoder.decode()));
    await take(reader.end());
    await flush();
    if (count === 0) throw new ImportError("The file has no medicines in it");

    // Switch over: this import is now the list, and everything older goes
    await rawPrisma.drugImport.update({ where: { id: importId }, data: { status: "done", rowCount: count, finishedAt: new Date() } });
    await rawPrisma.drugBrand.deleteMany({ where: { importId: { not: importId } } });
  } catch (e) {
    await rawPrisma.drugBrand.deleteMany({ where: { importId } }).catch(() => null);
    const message = e instanceof ImportError ? e.message : `The import stopped: ${(e as Error).message}`.slice(0, 500);
    await rawPrisma.drugImport.update({ where: { id: importId }, data: { status: "failed", error: message, finishedAt: new Date() } }).catch(() => null);
  } finally {
    await fs.unlink(path).catch(() => null);
  }
}
export class ImportError extends Error {}

const LIST = Prisma.sql`"id", "brand_name" AS "brandName", "full_name" AS "fullName", "generic_name" AS "genericName", "strength", "dosage_form" AS "dosageForm", "manufacturer", "price_bdt" AS "priceBdt", "pack_size" AS "packSize"`;
export type DrugListRow = { id: number; brandName: string; fullName: string; genericName: string; strength: string; dosageForm: string; manufacturer: string; priceBdt: string; packSize: string };

const like = (word: string) => `%${word.replace(/[\\%_]/g, "\\$&")}%`;

/**
 * Search by brand, generic, strength, form or maker: every word typed must appear somewhere.
 * Names that start with what was typed come first.
 */
export async function searchDrugs(q: string, take = 20): Promise<DrugListRow[]> {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
  if (!words.length) return [];
  const current = await currentImport();
  if (!current) return [];
  const all = Prisma.join(
    words.map((w) => Prisma.sql`("full_name" || ' ' || "generic_name" || ' ' || "manufacturer") ILIKE ${like(w)}`),
    " AND "
  );
  const starts = `${words[0].replace(/[\\%_]/g, "\\$&")}%`;
  return rawPrisma.$queryRaw<DrugListRow[]>`
    SELECT ${LIST} FROM "drug_brands"
    WHERE "import_id" = ${current.id} AND ${all}
    ORDER BY (lower("brand_name") LIKE ${starts}) DESC, (lower("generic_name") LIKE ${starts}) DESC, "full_name" ASC
    LIMIT ${Math.min(50, Math.max(1, take))}`;
}

/** A strength for comparing: "500 mg" and "500mg" are the same. */
const plain = (text: string) => text.toLowerCase().replace(/\s+/g, "");

/**
 * Every brand of a generic (exact name, any letter case). With a strength, only the brands of
 * that strength, i.e. the ones a doctor can swap for each other; those in the given dosage form
 * (tablet for tablet) come first.
 */
export async function sameGeneric(genericName: string, strength?: string | null, dosageForm?: string | null, take = 300): Promise<DrugListRow[]> {
  const current = await currentImport();
  if (!current || !genericName.trim()) return [];
  const sameStrength = strength?.trim() ? Prisma.sql`AND lower(replace("strength", ' ', '')) = ${plain(strength)}` : Prisma.empty;
  return rawPrisma.$queryRaw<DrugListRow[]>`
    SELECT ${LIST} FROM "drug_brands"
    WHERE "import_id" = ${current.id} AND lower("generic_name") = ${genericName.trim().toLowerCase()} ${sameStrength}
    ORDER BY (lower("dosage_form") = ${(dosageForm ?? "").trim().toLowerCase()}) DESC, "full_name" ASC LIMIT ${take}`;
}

/** The parts of a medicine's entry that describe the drug itself, in reading order. */
export const CLINICAL_FIELDS = [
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
  ["note", "Note"],
] as const;

/** One medicine with every field of the file, from the list in use. */
export async function drugById(id: number) {
  const current = await currentImport();
  if (!current || !Number.isInteger(id)) return null;
  return rawPrisma.drugBrand.findFirst({ where: { id, importId: current.id }, omit: { importId: true } });
}

/**
 * A generic (exact name, any letter case): every brand of it, and the drug's own description,
 * taken from the brand whose entry says the most.
 */
export async function genericOverview(genericName: string) {
  const name = genericName.trim();
  const current = await currentImport();
  if (!current || !name) return null;
  const brands = await sameGeneric(name, null, null, 2000);
  if (!brands.length) return null;
  const [fullest] = await rawPrisma.$queryRaw<{ id: number }[]>`
    SELECT "id" FROM "drug_brands"
    WHERE "import_id" = ${current.id} AND lower("generic_name") = ${name.toLowerCase()}
    ORDER BY (length("indications") + length("adult_dose") + length("contra_indications") + length("adverse_effects") + length("interactions")) DESC, "id" ASC
    LIMIT 1`;
  const info = fullest ? await rawPrisma.drugBrand.findUnique({ where: { id: fullest.id }, omit: { importId: true } }) : null;
  return { name: brands[0].genericName, brands, info };
}

/* ─── Medicine Guide: finding, browsing and comparing ─── */

/** The first number in the price text, for sorting and comparing ("1.2", "126", "৳ 5.02 per tab"). */
const PRICE = Prisma.sql`NULLIF(substring("price_bdt" from '[0-9]+(?:[.][0-9]+)?'), '')::numeric`;
export { priceNumber } from "@/lib/medicine-price";

export const GUIDE_SCOPES = [
  ["all", "Everything"],
  ["brand", "Brand name"],
  ["generic", "Generic name"],
  ["company", "Company"],
  ["use", "Used for (indication)"],
] as const;
export type GuideScope = (typeof GUIDE_SCOPES)[number][0];
export const GUIDE_SORTS = [
  ["best", "Best match"],
  ["name", "Name A to Z"],
  ["price-low", "Price: low to high"],
  ["price-high", "Price: high to low"],
] as const;
export type GuideSort = (typeof GUIDE_SORTS)[number][0];
export const GUIDE_PAGE = 50;

/**
 * The Medicine Guide's search. Every word typed must appear in what `scope` says to look in;
 * `form`, `company` and `generic` narrow it to exact values. Returns one page and the total.
 */
export async function findDrugs(input: { q?: string; scope?: GuideScope; form?: string; company?: string; letter?: string; sort?: GuideSort; page?: number }) {
  const current = await currentImport();
  if (!current) return { rows: [] as DrugListRow[], total: 0 };
  const words = (input.q ?? "").toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
  const scope = input.scope ?? "all";
  const column =
    scope === "brand"
      ? Prisma.sql`"full_name"`
      : scope === "generic"
        ? Prisma.sql`"generic_name"`
        : scope === "company"
          ? Prisma.sql`"manufacturer"`
          : scope === "use"
            ? Prisma.sql`"indications"`
            : Prisma.sql`("full_name" || ' ' || "generic_name" || ' ' || "manufacturer")`;
  const conditions = [Prisma.sql`"import_id" = ${current.id}`, ...words.map((w) => Prisma.sql`${column} ILIKE ${like(w)}`)];
  if (input.form?.trim()) conditions.push(Prisma.sql`lower("dosage_form") = ${input.form.trim().toLowerCase()}`);
  if (input.company?.trim()) conditions.push(Prisma.sql`lower("manufacturer") = ${input.company.trim().toLowerCase()}`);
  // Brands A to Z: the brand name's first letter ("#" for names that start with a digit or symbol)
  const letter = (input.letter ?? "").trim().toLowerCase();
  if (/^[a-z]$/.test(letter)) conditions.push(Prisma.sql`lower("brand_name") LIKE ${`${letter}%`}`);
  else if (letter === "#") conditions.push(Prisma.sql`lower(left("brand_name", 1)) NOT BETWEEN 'a' AND 'z'`);
  if (conditions.length === 1) return { rows: [] as DrugListRow[], total: 0 };
  const where = Prisma.join(conditions, " AND ");
  const starts = `${(words[0] ?? "").replace(/[\\%_]/g, "\\$&")}%`;
  const order =
    input.sort === "price-low"
      ? Prisma.sql`${PRICE} ASC NULLS LAST, "full_name" ASC`
      : input.sort === "price-high"
        ? Prisma.sql`${PRICE} DESC NULLS LAST, "full_name" ASC`
        : input.sort === "name" || !words.length
          ? Prisma.sql`"full_name" ASC`
          : Prisma.sql`(lower("brand_name") LIKE ${starts}) DESC, (lower("generic_name") LIKE ${starts}) DESC, "full_name" ASC`;
  const page = Math.max(1, Math.floor(input.page ?? 1));
  const [rows, count] = await Promise.all([
    rawPrisma.$queryRaw<DrugListRow[]>`SELECT ${LIST} FROM "drug_brands" WHERE ${where} ORDER BY ${order} LIMIT ${GUIDE_PAGE} OFFSET ${(page - 1) * GUIDE_PAGE}`,
    rawPrisma.$queryRaw<{ n: bigint }[]>`SELECT count(*) AS n FROM "drug_brands" WHERE ${where}`,
  ]);
  return { rows, total: Number(count[0]?.n ?? 0) };
}

export type GenericRow = { name: string; brands: number; companies: number; low: number | null; high: number | null };

/** Generics with how many brands and companies make them. `letter` = first letter ("#" for the rest); `q` = words in the name. */
export async function listGenerics(input: { q?: string; letter?: string; page?: number }) {
  const current = await currentImport();
  if (!current) return { rows: [] as GenericRow[], total: 0 };
  const words = (input.q ?? "").toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
  const conditions = [Prisma.sql`"import_id" = ${current.id}`, Prisma.sql`"generic_name" <> ''`, ...words.map((w) => Prisma.sql`"generic_name" ILIKE ${like(w)}`)];
  const letter = (input.letter ?? "").trim().toLowerCase();
  if (/^[a-z]$/.test(letter)) conditions.push(Prisma.sql`lower("generic_name") LIKE ${`${letter}%`}`);
  else if (letter === "#") conditions.push(Prisma.sql`lower(left("generic_name", 1)) NOT BETWEEN 'a' AND 'z'`);
  const where = Prisma.join(conditions, " AND ");
  const page = Math.max(1, Math.floor(input.page ?? 1));
  const size = 100;
  const [rows, count] = await Promise.all([
    rawPrisma.$queryRaw<{ name: string; brands: bigint; companies: bigint; low: unknown; high: unknown }[]>`
      SELECT min("generic_name") AS "name", count(*) AS "brands", count(DISTINCT "manufacturer") AS "companies", min(${PRICE}) AS "low", max(${PRICE}) AS "high"
      FROM "drug_brands" WHERE ${where}
      GROUP BY lower("generic_name") ORDER BY lower("generic_name") ASC LIMIT ${size} OFFSET ${(page - 1) * size}`,
    rawPrisma.$queryRaw<{ n: bigint }[]>`SELECT count(DISTINCT lower("generic_name")) AS n FROM "drug_brands" WHERE ${where}`,
  ]);
  const num = (v: unknown) => (v == null ? null : Number(v));
  return {
    rows: rows.map((r) => ({ name: r.name, brands: Number(r.brands), companies: Number(r.companies), low: num(r.low), high: num(r.high) })),
    total: Number(count[0]?.n ?? 0),
    size,
  };
}

/** Every company, with how many brands and generics it has, biggest first. */
export async function listCompanies(q?: string) {
  const current = await currentImport();
  if (!current) return [];
  const filter = q?.trim() ? Prisma.sql`AND "manufacturer" ILIKE ${like(q.trim())}` : Prisma.empty;
  const rows = await rawPrisma.$queryRaw<{ name: string; brands: bigint; generics: bigint }[]>`
    SELECT "manufacturer" AS "name", count(*) AS "brands", count(DISTINCT lower("generic_name")) AS "generics"
    FROM "drug_brands" WHERE "import_id" = ${current.id} AND "manufacturer" <> '' ${filter}
    GROUP BY "manufacturer" ORDER BY count(*) DESC, "manufacturer" ASC`;
  return rows.map((r) => ({ name: r.name, brands: Number(r.brands), generics: Number(r.generics) }));
}

/** Dosage forms for the filter, most common first. */
export async function listForms(take = 40) {
  const current = await currentImport();
  if (!current) return [];
  const rows = await rawPrisma.$queryRaw<{ name: string; n: bigint }[]>`
    SELECT mode() WITHIN GROUP (ORDER BY "dosage_form") AS "name", count(*) AS n FROM "drug_brands"
    WHERE "import_id" = ${current.id} AND "dosage_form" <> '' GROUP BY lower("dosage_form") ORDER BY count(*) DESC LIMIT ${take}`;
  return rows.map((r) => ({ name: r.name, count: Number(r.n) }));
}

/** The same brand from the same company in its other strengths and forms. */
export async function brandFamily(drug: { id: number; brandName: string; manufacturer: string }) {
  const current = await currentImport();
  if (!current || !drug.brandName.trim()) return [];
  return rawPrisma.$queryRaw<DrugListRow[]>`
    SELECT ${LIST} FROM "drug_brands"
    WHERE "import_id" = ${current.id} AND "id" <> ${drug.id} AND lower("brand_name") = ${drug.brandName.trim().toLowerCase()} AND lower("manufacturer") = ${drug.manufacturer.trim().toLowerCase()}
    ORDER BY "dosage_form" ASC, "strength" ASC LIMIT 60`;
}

/**
 * Generics related to one: combinations that contain it ("Paracetamol + Caffeine" for
 * Paracetamol) and, for a combination, its parts on their own. With brand counts.
 */
export async function relatedGenerics(genericName: string) {
  const current = await currentImport();
  const name = genericName.trim();
  if (!current || !name) return [];
  const parts = name.split("+").map((p) => p.trim().toLowerCase()).filter(Boolean);
  const containing = Prisma.join(
    parts.map((p) => Prisma.sql`lower("generic_name") LIKE ${`%${p.replace(/[\\%_]/g, "\\$&")}%`}`),
    " OR "
  );
  const rows = await rawPrisma.$queryRaw<{ name: string; brands: bigint }[]>`
    SELECT min("generic_name") AS "name", count(*) AS "brands" FROM "drug_brands"
    WHERE "import_id" = ${current.id} AND lower("generic_name") <> ${name.toLowerCase()} AND (${containing})
    GROUP BY lower("generic_name") ORDER BY count(*) DESC LIMIT 24`;
  // Whole parts only: "Paracetamol" relates to "Paracetamol + Caffeine", not to a longer word that merely contains it
  const whole = (candidate: string) => {
    const theirs = candidate.split("+").map((p) => p.trim().toLowerCase());
    return parts.some((p) => theirs.some((t) => t === p || t.startsWith(`${p} `) || p.startsWith(`${t} `)));
  };
  return rows.filter((r) => whole(r.name)).map((r) => ({ name: r.name, brands: Number(r.brands) }));
}
