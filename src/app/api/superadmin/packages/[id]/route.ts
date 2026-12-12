import { NextRequest, NextResponse } from "next/server";
import { rawPrisma } from "@/lib/db";
import { validateBody } from "@/lib/validations";
import { idParam, requireSuperAdmin } from "@/lib/superadmin";
import { packageSchema } from "@/lib/packages";

/**
 * PUT: change a package. Clinics already on it keep the terms they bought until their next
 * renewal or change; the new terms apply from then on.
 */
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const caller = await requireSuperAdmin("packages");
  if (caller instanceof NextResponse) return caller;
  const id = idParam((await params).id);
  const existing = id ? await rawPrisma.package.findUnique({ where: { id } }) : null;
  if (!existing) return NextResponse.json({ error: "Package not found" }, { status: 404 });
  const parsed = validateBody(packageSchema, await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const d = parsed.data;
  if (await rawPrisma.package.findFirst({ where: { name: { equals: d.name, mode: "insensitive" }, id: { not: existing.id } } })) {
    return NextResponse.json({ error: `There is already a package called ${d.name}` }, { status: 409 });
  }
  const updated = await rawPrisma.$transaction(async (tx) => {
    const p = await tx.package.update({
      where: { id: existing.id },
      data: { ...d, description: d.description || null, durationValue: d.durationUnit === "lifetime" ? null : d.durationValue, features: d.allFeatures ? [] : d.features },
    });
    // Clinics on it show its new name
    if (existing.name !== d.name) await tx.license.updateMany({ where: { plan: existing.name }, data: { plan: d.name } });
    return p;
  });
  return NextResponse.json({ ...updated, price: Number(updated.price) });
}

/** DELETE: only a package never sold. Otherwise turn it off: clinics on it keep it. */
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const caller = await requireSuperAdmin("packages");
  if (caller instanceof NextResponse) return caller;
  const id = idParam((await params).id);
  if (!id) return NextResponse.json({ error: "Package not found" }, { status: 404 });
  if (await rawPrisma.subscription.count({ where: { packageId: id } })) {
    return NextResponse.json({ error: "Clinics have bought this package. Turn it off instead, so it is not offered any more." }, { status: 409 });
  }
  await rawPrisma.package.delete({ where: { id } });
  return NextResponse.json({ success: true });
}
