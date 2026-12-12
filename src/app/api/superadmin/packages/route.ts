import { NextRequest, NextResponse } from "next/server";
import { rawPrisma } from "@/lib/db";
import { validateBody } from "@/lib/validations";
import { requireSuperAdmin } from "@/lib/superadmin";
import { legacyClinicIds, packageSchema } from "@/lib/packages";

/** GET: every package, with how many clinics are on it now. */
export async function GET() {
  const caller = await requireSuperAdmin("clinics");
  if (caller instanceof NextResponse) return caller;
  const [packages, onIt, legacy] = await Promise.all([
    rawPrisma.package.findMany({ orderBy: [{ isActive: "desc" }, { sortOrder: "asc" }, { price: "asc" }] }),
    rawPrisma.license.groupBy({ by: ["plan"], _count: { _all: true } }),
    legacyClinicIds(),
  ]);
  const count = new Map(onIt.map((g) => [g.plan, g._count._all]));
  // Clinics still on their terms from before packages: the page offers to move them onto one
  return NextResponse.json(packages.map((p) => ({ ...p, price: Number(p.price), clinics: count.get(p.name) ?? 0, legacyClinics: legacy.length })));
}

/** POST: a new package. */
export async function POST(req: NextRequest) {
  const caller = await requireSuperAdmin("packages");
  if (caller instanceof NextResponse) return caller;
  const parsed = validateBody(packageSchema, await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const d = parsed.data;
  if (await rawPrisma.package.findFirst({ where: { name: { equals: d.name, mode: "insensitive" } } })) {
    return NextResponse.json({ error: `There is already a package called ${d.name}` }, { status: 409 });
  }
  const created = await rawPrisma.package.create({
    data: { ...d, description: d.description || null, durationValue: d.durationUnit === "lifetime" ? null : d.durationValue, features: d.allFeatures ? [] : d.features },
  });
  return NextResponse.json({ ...created, price: Number(created.price) }, { status: 201 });
}
