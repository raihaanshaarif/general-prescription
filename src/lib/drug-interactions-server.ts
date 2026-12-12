import { rawPrisma } from "@/lib/db";
import { currentImport } from "@/lib/medicine-db";
import { CsvReader } from "@/lib/csv-stream";
import { SYNONYMS, drugKey, ingredientsOf, keysNamedIn, sentencesNaming, type InteractionBundle, type Severity } from "@/lib/drug-interactions";

/** Words that are also ingredient names but say nothing when they turn up in a sentence */
const NOT_A_MENTION = new Set(["water", "oxygen", "glucose", "dextrose", "ethanol", "alcohol", "calcium", "iron", "zinc", "sodium", "potassium", "magnesium", "vitamin", "minerals", "electrolytes", "protein", "sugar", "food", "oral", "human", "high", "light", "c", "d", "e", "k", "5", "cholera", "typhoid", "hepatitis", "influenza", "tetanus", "rabies", "measles", "varicella", "pneumococcal", "meningococcal", "diphtheria"]);

const keywordsOf = (text: string) =>
  text
    .split("|")
    .map((w) => w.trim().toLowerCase())
    .filter(Boolean);

let built: { v: string; body: string; bundle: InteractionBundle } | null = null;

/** Which lists are loaded: changes when the super admin imports the interaction lists or a new medicine file. */
export async function bundleVersion(): Promise<string> {
  const [lists, medicines] = await Promise.all([rawPrisma.interactionImport.findFirst({ orderBy: { id: "desc" }, select: { id: true } }), currentImport()]);
  return `${lists?.id ?? 0}-${medicines?.id ?? 0}`;
}

/**
 * Everything the browser needs to check a prescription by itself, as JSON text. Built once per
 * version and kept: every browser gets the same text.
 */
export async function interactionBundle(): Promise<{ v: string; body: string; bundle: InteractionBundle }> {
  const v = await bundleVersion();
  if (built?.v === v) return built;
  const [members, rules, conditionRules, medicines] = await Promise.all([
    rawPrisma.drugGroupMember.findMany({ orderBy: { id: "asc" } }),
    rawPrisma.interactionRule.findMany({ orderBy: { id: "asc" } }),
    rawPrisma.conditionRule.findMany({ orderBy: { id: "asc" } }),
    currentImport(),
  ]);
  const groups: Record<string, string[]> = {};
  const groupNames: Record<string, string> = {};
  for (const m of members) {
    const key = drugKey(m.ingredient);
    if (!key) continue;
    groupNames[m.group] = m.groupName;
    if (!(groups[key] ??= []).includes(m.group)) groups[key].push(m.group);
  }

  // The softer layer: which medicines each medicine's own interaction text names
  const mentions: Record<string, string[]> = {};
  if (medicines) {
    const texts = await rawPrisma.drugBrand.findMany({ where: { importId: medicines.id }, distinct: ["genericName"], select: { genericName: true, interactions: true } });
    const known = new Set<string>();
    for (const t of texts) for (const ing of ingredientsOf(t.genericName)) known.add(drugKey(ing));
    for (const word of NOT_A_MENTION) known.delete(word);
    for (const key of [...known]) if (key.length < 5) known.delete(key);
    for (const t of texts) {
      const parts = ingredientsOf(t.genericName);
      // A combination's text cannot be pinned on one of its ingredients
      if (parts.length !== 1 || !t.interactions.trim()) continue;
      const self = drugKey(parts[0]);
      if (!self || mentions[self]) continue;
      mentions[self] = keysNamedIn(t.interactions, known, self);
    }
  }

  const bundle: InteractionBundle = { v, groups, groupNames, rules: rules.map((r) => [r.groupA, r.groupB, r.severity as Severity, r.effect, r.action]), mentions, conditions: conditionRules.map((c) => [c.condition, keywordsOf(c.keywords), c.group, c.severity as Severity, c.effect, c.action]) };
  built = { v, body: JSON.stringify(bundle), bundle };
  return built;
}

/** The sentences in one medicine's interaction text that name another, for a "mentioned" note. */
export async function mentionQuote(ofKey: string, aboutKey: string): Promise<{ generic: string; sentences: string[] } | null> {
  const medicines = await currentImport();
  if (!medicines) return null;
  // The telling word of the name: "valproate" in "sodium valproate"
  const word = ofKey.split(" ").pop()!;
  const spellings = [word, ...Object.entries(SYNONYMS).filter(([, key]) => key === ofKey).map(([other]) => other)];
  const rows = await rawPrisma.drugBrand.findMany({
    where: { importId: medicines.id, OR: spellings.map((w) => ({ genericName: { contains: w, mode: "insensitive" as const } })), NOT: { interactions: "" } },
    distinct: ["genericName"],
    select: { genericName: true, interactions: true },
    take: 60,
  });
  for (const r of rows) {
    const parts = ingredientsOf(r.genericName);
    if (parts.length !== 1 || drugKey(parts[0]) !== ofKey) continue;
    const sentences = sentencesNaming(r.interactions, aboutKey);
    if (sentences.length) return { generic: r.genericName, sentences };
  }
  return null;
}

function rowsOf(csv: string): Record<string, string>[] {
  const reader = new CsvReader();
  const rows = [...reader.feed(csv), ...reader.end()].filter((r) => r.some((c) => c.trim()));
  if (rows.length < 2) return [];
  const head = rows[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, "_"));
  return rows.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? "").trim()])));
}

type ConditionRow = { condition: string; keywords: string; group: string; severity: string; effect: string; action: string };

/** Checks the rows of a conditions file against the groups that exist; mistakes go into `errors`. */
function readConditionRows(rows: Record<string, string>[] | null, groupKeys: Set<string>, errors: string[], warnings: string[]): Map<string, ConditionRow> {
  const conditions = new Map<string, ConditionRow>();
  if (rows && !rows.length) errors.push("The conditions file has no rows. It needs the columns condition, keywords, group, severity, effect and action.");
  (rows ?? []).forEach((r, i) => {
    const at = `Conditions file, row ${i + 2}`;
    const group = (r.group ?? "").toUpperCase();
    if (/^(remove|reject|rejected|delete|no)$/i.test(r.decision ?? "")) return void warnings.push(`${at}: left out, the reviewer's decision is "${r.decision}".`);
    if (!r.condition || !group) return errors.push(`${at}: condition and group are both needed.`);
    if (!groupKeys.has(group)) errors.push(`${at}: the group ${group} is not in the classes file.`);
    if (!keywordsOf(r.keywords ?? "").length) errors.push(`${at}: keywords are needed, the words that recognise "${r.condition}" in a medical history, separated by |.`);
    const severity = (r.severity ?? "").toLowerCase();
    if (severity !== "serious" && severity !== "caution") errors.push(`${at}: severity must be serious or caution, not "${r.severity}".`);
    if (!r.effect || !r.action) errors.push(`${at}: effect and action are both needed.`);
    const key = `${r.condition.toLowerCase()}|${group}`;
    if (conditions.has(key)) return errors.push(`${at}: there is already a rule for ${group} in ${r.condition}.`);
    conditions.set(key, { condition: r.condition, keywords: keywordsOf(r.keywords ?? "").join("|"), group, severity, effect: r.effect, action: r.action });
  });
  return conditions;
}

/**
 * Replaces only the condition rules, checked against the classes already loaded. The interaction
 * rules and classes stay as they are.
 */
export async function importConditionRules(conditionsCsv: string, userId: number | null): Promise<ImportResult> {
  const errors: string[] = [];
  const warnings: string[] = [];
  const loaded = await rawPrisma.drugGroupMember.findMany({ distinct: ["group"], select: { group: true } });
  const groupKeys = new Set(loaded.map((g) => g.group));
  if (!groupKeys.size) return { ok: false, errors: ["Import the classes and rules files first: condition rules refer to the groups in the classes file."] };
  const conditions = readConditionRows(rowsOf(conditionsCsv), groupKeys, errors, warnings);
  if (errors.length) return { ok: false, errors: errors.slice(0, 30) };
  const [members, rules] = await Promise.all([rawPrisma.drugGroupMember.count(), rawPrisma.interactionRule.count()]);
  await rawPrisma.$transaction(async (tx) => {
    await tx.conditionRule.deleteMany();
    await tx.conditionRule.createMany({ data: [...conditions.values()] });
    // A new row here is what tells browsers to fetch the lists again
    await tx.interactionImport.create({ data: { groupRows: members, ruleRows: rules, createdBy: userId } });
  });
  built = null;
  return { ok: true, groups: groupKeys.size, ingredients: members, rules, conditions: conditions.size, warnings: warnings.slice(0, 30) };
}

export type ImportResult = { ok: true; groups: number; ingredients: number; rules: number; conditions: number; warnings: string[] } | { ok: false; errors: string[] };

/**
 * Replaces the interaction lists with the two CSV files. Nothing is saved unless both are sound:
 * every rule must name groups the class file defines, with a severity of serious or caution.
 * A rule a reviewer marked "remove" or "reject" in its decision column is left out.
 */
export async function importInteractionLists(classesCsv: string, rulesCsv: string, userId: number | null, conditionsCsv?: string): Promise<ImportResult> {
  const errors: string[] = [];
  const warnings: string[] = [];
  const classRows = rowsOf(classesCsv);
  const ruleRows = rowsOf(rulesCsv);
  if (!classRows.length) errors.push("The classes file has no rows. It needs the columns group, group_name and ingredient.");
  if (!ruleRows.length) errors.push("The rules file has no rows. It needs the columns group_a, group_b, severity, effect and action.");

  const members = new Map<string, { group: string; groupName: string; ingredient: string }>();
  classRows.forEach((r, i) => {
    const group = (r.group ?? "").toUpperCase();
    if (!group || !r.ingredient) return errors.push(`Classes file, row ${i + 2}: group and ingredient are both needed.`);
    members.set(`${group}|${r.ingredient.toLowerCase()}`, { group, groupName: r.group_name || group, ingredient: r.ingredient });
  });
  const groupKeys = new Set([...members.values()].map((m) => m.group));

  const rules = new Map<string, { groupA: string; groupB: string; severity: string; effect: string; action: string }>();
  ruleRows.forEach((r, i) => {
    const at = `Rules file, row ${i + 2}`;
    const a = (r.group_a ?? "").toUpperCase();
    const b = (r.group_b ?? "").toUpperCase();
    if (/^(remove|reject|rejected|delete|no)$/i.test(r.decision ?? "")) return void warnings.push(`${at}: left out, the reviewer's decision is "${r.decision}".`);
    if (!a || !b) return errors.push(`${at}: group_a and group_b are both needed.`);
    for (const g of [a, b]) if (!groupKeys.has(g)) errors.push(`${at}: the group ${g} is not in the classes file.`);
    const severity = (r.severity ?? "").toLowerCase();
    if (severity !== "serious" && severity !== "caution") errors.push(`${at}: severity must be serious or caution, not "${r.severity}".`);
    if (!r.effect || !r.action) errors.push(`${at}: effect and action are both needed.`);
    const [x, y] = [a, b].sort();
    if (rules.has(`${x}|${y}`)) return errors.push(`${at}: there is already a rule for ${a} with ${b}.`);
    rules.set(`${x}|${y}`, { groupA: a, groupB: b, severity, effect: r.effect, action: r.action });
  });

  // The third file is optional: without it, the condition rules already loaded are kept
  const conditionRows = conditionsCsv === undefined ? null : rowsOf(conditionsCsv);
  const conditions = readConditionRows(conditionRows, groupKeys, errors, warnings);
  if (errors.length) return { ok: false, errors: errors.slice(0, 30) };
  if (!conditionRows) {
    // Kept as they are: say so if the new classes file no longer has a group one of them needs
    const kept = await rawPrisma.conditionRule.findMany({ select: { condition: true, group: true } });
    const orphaned = kept.filter((c) => !groupKeys.has(c.group));
    if (orphaned.length) warnings.push(`${orphaned.length} condition rule${orphaned.length === 1 ? "" : "s"} already loaded use a group the new classes file does not have (${[...new Set(orphaned.map((o) => o.group))].join(", ")}) and will not fire until the conditions file is imported again.`);
  }

  // A name the medicine database does not have can never match a prescription: most likely a typing mistake
  const medicines = await currentImport();
  if (medicines) {
    const generics = await rawPrisma.drugBrand.findMany({ where: { importId: medicines.id }, distinct: ["genericName"], select: { genericName: true } });
    const known = new Set(generics.flatMap((g) => ingredientsOf(g.genericName).map(drugKey)));
    const unknown = [...new Set([...members.values()].filter((m) => !known.has(drugKey(m.ingredient))).map((m) => m.ingredient))];
    if (unknown.length) warnings.push(`Not in the medicine database, so ${unknown.length === 1 ? "it" : "they"} will never match a prescription picked from it: ${unknown.slice(0, 12).join(", ")}${unknown.length > 12 ? ` and ${unknown.length - 12} more` : ""}.`);
  }

  const used = new Set([...rules.values()].flatMap((r) => [r.groupA, r.groupB]));
  for (const g of groupKeys) if (!used.has(g)) warnings.push(`The group ${g} is in the classes file but no rule uses it.`);

  await rawPrisma.$transaction(async (tx) => {
    await tx.interactionRule.deleteMany();
    await tx.drugGroupMember.deleteMany();
    await tx.drugGroupMember.createMany({ data: [...members.values()] });
    await tx.interactionRule.createMany({ data: [...rules.values()] });
    if (conditionRows) {
      await tx.conditionRule.deleteMany();
      await tx.conditionRule.createMany({ data: [...conditions.values()] });
    }
    await tx.interactionImport.create({ data: { groupRows: members.size, ruleRows: rules.size, createdBy: userId } });
  });
  built = null;
  return { ok: true, groups: groupKeys.size, ingredients: members.size, rules: rules.size, conditions: conditionRows ? conditions.size : await rawPrisma.conditionRule.count(), warnings: warnings.slice(0, 30) };
}

export type GuideInteraction = { severity: Severity; with: string; examples: string[]; effect: string; action: string; own: string };

/**
 * The reviewed interactions of one medicine, for the Medicine Guide: each names the other group,
 * with a few of its medicines as examples. Serious first.
 */
export async function interactionsFor(genericName: string): Promise<GuideInteraction[]> {
  const { bundle } = await interactionBundle();
  const mine = new Set(ingredientsOf(genericName).flatMap((ing) => bundle.groups[drugKey(ing)] ?? []));
  if (!mine.size) return [];
  const members = await rawPrisma.drugGroupMember.findMany({ orderBy: { id: "asc" }, select: { group: true, ingredient: true } });
  const examples = (group: string) => members.filter((m) => m.group === group).slice(0, 6).map((m) => m.ingredient);
  const out: GuideInteraction[] = [];
  for (const [a, b, severity, effect, action] of bundle.rules) {
    const own = mine.has(a) ? a : mine.has(b) ? b : null;
    if (!own) continue;
    const other = own === a ? b : a;
    out.push({ severity, with: other === own ? `Another of the same kind (${bundle.groupNames[other] ?? other})` : (bundle.groupNames[other] ?? other), examples: other === own ? [] : examples(other), effect, action, own: bundle.groupNames[own] ?? own });
  }
  return out.sort((x, y) => Number(y.severity === "serious") - Number(x.severity === "serious") || x.with.localeCompare(y.with));
}

const NOTE_FIELDS = { pregnancy: "pregnancyLactation", child: "childDose" } as const;
export type NoteField = keyof typeof NOTE_FIELDS;

/** One medicine's pregnancy and breastfeeding text, or its child dose, as the medicine database has it. */
export async function clinicalNote(ofKey: string, field: NoteField): Promise<{ generic: string; text: string } | null> {
  const medicines = await currentImport();
  if (!medicines) return null;
  const column = NOTE_FIELDS[field];
  const word = ofKey.split(" ").pop()!;
  const spellings = [word, ...Object.entries(SYNONYMS).filter(([, key]) => key === ofKey).map(([other]) => other)];
  const rows = await rawPrisma.drugBrand.findMany({
    where: { importId: medicines.id, OR: spellings.map((w) => ({ genericName: { contains: w, mode: "insensitive" as const } })), NOT: { [column]: "" } },
    distinct: ["genericName"],
    select: { genericName: true, pregnancyLactation: true, childDose: true },
    take: 80,
  });
  // The medicine by itself first; a combination only when nothing else has the text
  const mine = rows.filter((r) => ingredientsOf(r.genericName).some((ing) => drugKey(ing) === ofKey)).sort((a, b) => ingredientsOf(a.genericName).length - ingredientsOf(b.genericName).length);
  const hit = mine[0];
  return hit ? { generic: hit.genericName, text: hit[column].trim().slice(0, 4000) } : null;
}
