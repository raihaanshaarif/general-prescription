import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { rawPrisma } from "@/lib/db";
import { isRxLanguage, languageOf, type RxLanguage } from "@/lib/rx-language";

// Shared lists that are names with an optional group
const LISTS = {
  "chief-complaints": rawPrisma.chiefComplaint,
  "on-examination": rawPrisma.examinationFinding,
  "systemic-alerts": rawPrisma.systemicAlert,
  "medical-history": rawPrisma.systemicAlert,
  "dental-history": rawPrisma.dentalHistory,
  investigations: rawPrisma.investigation,
} as const;

// Lists kept in both languages: a name with its language (and, for advice, its group)
const LANGUAGE_LISTS = {
  "medicine-dosages": rawPrisma.medicineDosage,
  "medicine-meals": rawPrisma.medicineMeal,
  "medicine-durations": rawPrisma.medicineDuration,
  suggestions: rawPrisma.suggestion,
} as const;

const bodySchema = z.object({
  rows: z
    .array(
      z.object({
        name: z.string().max(300),
        category: z.string().max(80).nullable().optional(),
        language: z.string().max(20).nullable().optional(),
      })
    )
    .min(1, "The file has no names")
    .max(5000),
});

/**
 * POST {rows: [{name, category?}]}: add many items to a shared list at once (from a CSV file).
 * Super admin only. A name already in the list (ignoring capitals and extra spaces) is not added
 * again; if the file gives it a group, its group is updated. So the same file can be imported
 * again after changing it.
 *
 * Dose, meal, duration and advice lists take a language per row ("en"/"English" or
 * "bn"/"Bangla"; left empty, the language the name is written in). A name counts as already
 * there only in the same language. Advice takes its group (oral_hygiene, dietary ...) from the
 * category column.
 */
export async function POST(req: NextRequest, props: { params: Promise<{ entity: string }> }) {
  const { entity } = await props.params;
  const session = await auth();
  const userType = (session?.user as { userType?: string } | undefined)?.userType;
  if (!userType) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (userType !== "superadmin") return NextResponse.json({ error: "Only the super admin imports into the shared lists" }, { status: 403 });
  if (!(entity in LISTS) && !(entity in LANGUAGE_LISTS)) return NextResponse.json({ error: "This list can't be imported from a file" }, { status: 400 });
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid file" }, { status: 400 });

  try {
    return entity in LANGUAGE_LISTS ? await importLanguageRows(entity, parsed.data.rows) : await importRows(entity, parsed.data.rows);
  } catch (e) {
    const code = (e as { code?: string }).code;
    // P2021/P2022: a table or column this version needs is missing
    if (code === "P2021" || code === "P2022") {
      return NextResponse.json({ error: "The database is not updated for this version yet. Run `npx prisma migrate deploy` in the app's terminal, then import again." }, { status: 503 });
    }
    console.error(`Import into ${entity} failed:`, e);
    return NextResponse.json({ error: `The import failed: ${(e as Error).message.split("\n").filter(Boolean).pop()?.slice(0, 200)}` }, { status: 500 });
  }
}

async function importRows(entity: string, rows: z.infer<typeof bodySchema>["rows"]) {
  // The tables have the same shape (name, category), so one type serves them all
  const model = LISTS[entity as keyof typeof LISTS] as unknown as typeof rawPrisma.chiefComplaint;
  const key = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
  const clean = (s: string | null | undefined) => (s ?? "").trim().replace(/\s+/g, " ");
  const have = new Map((await model.findMany({ select: { id: true, name: true, category: true } })).map((r) => [key(r.name), r]));
  const add: { name: string; category: string | null }[] = [];
  const seen = new Set<string>();
  let updated = 0;
  let skipped = 0;
  for (const row of rows) {
    const name = clean(row.name);
    if (!name || seen.has(key(name))) continue;
    seen.add(key(name));
    const category = clean(row.category) || null;
    const existing = have.get(key(name));
    if (!existing) add.push({ name, category });
    else if (category && existing.category !== category) {
      await model.update({ where: { id: existing.id }, data: { category } });
      updated++;
    } else skipped++;
  }
  if (add.length) await model.createMany({ data: add });
  return NextResponse.json({ added: add.length, updated, skipped });
}

function readLanguage(value: string | null | undefined, name: string): RxLanguage | null {
  const v = (value ?? "").trim().toLowerCase();
  if (!v) return languageOf(name);
  if (isRxLanguage(v)) return v;
  if (["english", "eng"].includes(v)) return "en";
  if (["bangla", "bengali", "বাংলা"].includes(v)) return "bn";
  return null;
}

async function importLanguageRows(entity: string, rows: z.infer<typeof bodySchema>["rows"]) {
  const advice = entity === "suggestions";
  // Same shape apart from advice's group (type); only the shared rows, never a clinic's own
  const model = LANGUAGE_LISTS[entity as keyof typeof LANGUAGE_LISTS] as unknown as typeof rawPrisma.suggestion;
  const shared = advice ? { licenseId: null, doctorId: null } : {};
  const clean = (s: string | null | undefined) => (s ?? "").trim().replace(/\s+/g, " ");
  const key = (name: string, language: string) => `${language}|${name.toLowerCase().replace(/\s+/g, " ").trim()}`;
  const existing = (await model.findMany({ where: shared, select: { id: true, name: true, language: true, ...(advice ? { type: true } : {}) } })) as {
    id: number;
    name: string;
    language: string;
    type?: string;
  }[];
  const have = new Map(existing.map((r) => [key(r.name, r.language), r]));
  const add: { name: string; language: RxLanguage; type?: string }[] = [];
  const seen = new Set<string>();
  let updated = 0;
  let skipped = 0;
  for (const [i, row] of rows.entries()) {
    const name = clean(row.name);
    if (!name) continue;
    const language = readLanguage(row.language, name);
    if (!language) {
      return NextResponse.json({ error: `Row ${i + 1} ("${name}"): language must be English or Bangla` }, { status: 400 });
    }
    const k = key(name, language);
    if (seen.has(k)) continue;
    seen.add(k);
    const type = clean(row.category) || "general";
    const found = have.get(k);
    if (!found) add.push({ name, language, ...(advice ? { type } : {}) });
    else if (advice && clean(row.category) && found.type !== type) {
      await model.update({ where: { id: found.id }, data: { type } });
      updated++;
    } else skipped++;
  }
  if (add.length) await model.createMany({ data: add as never });
  return NextResponse.json({ added: add.length, updated, skipped });
}
