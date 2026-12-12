import { NextRequest, NextResponse } from "next/server";
import { rawPrisma } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/superadmin";
import { importConditionRules, importInteractionLists } from "@/lib/drug-interactions-server";

/** GET: what is loaded now. */
export async function GET() {
  const caller = await requireSuperAdmin("medicines");
  if (caller instanceof NextResponse) return caller;
  const [latest, rules, serious, members, groups] = await Promise.all([
    rawPrisma.interactionImport.findFirst({ orderBy: { id: "desc" } }),
    rawPrisma.interactionRule.count(),
    rawPrisma.interactionRule.count({ where: { severity: "serious" } }),
    rawPrisma.drugGroupMember.count(),
    rawPrisma.drugGroupMember.findMany({ distinct: ["group"], select: { group: true } }).then((r) => r.length),
  ]);
  const [ruleList, memberList] = await Promise.all([rawPrisma.interactionRule.findMany({ orderBy: [{ severity: "desc" }, { groupA: "asc" }, { groupB: "asc" }] }), rawPrisma.drugGroupMember.findMany({ orderBy: [{ group: "asc" }, { ingredient: "asc" }] })]);
  const names: Record<string, string> = {};
  const ingredients: Record<string, string[]> = {};
  for (const m of memberList) {
    names[m.group] = m.groupName;
    (ingredients[m.group] ??= []).push(m.ingredient);
  }
  const conditionList = await rawPrisma.conditionRule.findMany({ orderBy: [{ condition: "asc" }, { severity: "desc" }, { group: "asc" }] });
  return NextResponse.json({ latest, rules, serious, caution: rules - serious, members, groups, ruleList, names, ingredients, conditionList });
}

/** POST {classes, rules, conditions?}: the CSV files as text. The conditions file is optional. Replaces the lists for every clinic, or changes nothing if either file has a mistake. */
export async function POST(req: NextRequest) {
  const caller = await requireSuperAdmin("medicines");
  if (caller instanceof NextResponse) return caller;
  const body = await req.json().catch(() => null);
  // The conditions file by itself: the classes and rules already loaded stay as they are
  if (body && body.classes === undefined && body.rules === undefined && typeof body.conditions === "string") {
    if (body.conditions.length > 5_000_000) return NextResponse.json({ error: "The file is too large." }, { status: 413 });
    const only = await importConditionRules(body.conditions, caller.id || null);
    if (!only.ok) return NextResponse.json({ error: "Nothing was imported. Fix these and try again.", errors: only.errors }, { status: 400 });
    return NextResponse.json(only);
  }
  if (typeof body?.classes !== "string" || typeof body?.rules !== "string") return NextResponse.json({ error: "Choose the classes file and the rules file together, or the conditions file by itself." }, { status: 400 });
  if (body.classes.length + body.rules.length + (typeof body.conditions === "string" ? body.conditions.length : 0) > 5_000_000) return NextResponse.json({ error: "The files are too large." }, { status: 413 });
  if (body.conditions !== undefined && typeof body.conditions !== "string") return NextResponse.json({ error: "The conditions file could not be read." }, { status: 400 });
  const result = await importInteractionLists(body.classes, body.rules, caller.id || null, body.conditions);
  if (!result.ok) return NextResponse.json({ error: "Nothing was imported. Fix these and try again.", errors: result.errors }, { status: 400 });
  return NextResponse.json(result);
}
