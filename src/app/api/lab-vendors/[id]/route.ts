import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isAdmin, isClinicManager } from "@/lib/access";
import { labVendorSchema } from "@/lib/lab-vendors";

async function load(idParam: string) {
  const session = await auth();
  if (!session?.user) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  const user = session.user as any;
  if (!isClinicManager(user)) return { error: NextResponse.json({ error: "Only a doctor or admin can change labs" }, { status: 403 }) };
  const id = Number(idParam);
  const vendor = Number.isInteger(id) ? await prisma.labVendor.findUnique({ where: { id } }) : null;
  if (!vendor) return { error: NextResponse.json({ error: "Lab not found" }, { status: 404 }) };
  return { user, vendor };
}

/** PUT /api/lab-vendors/[id]: change a lab's details, or stop offering it for new work. */
export async function PUT(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const g = await load((await props.params).id);
  if (g.error) return g.error;
  const parsed = labVendorSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid lab" }, { status: 400 });
  const d = parsed.data;
  const clash = await prisma.labVendor.findFirst({ where: { name: { equals: d.name, mode: "insensitive" }, id: { not: g.vendor.id } }, select: { id: true } });
  if (clash) return NextResponse.json({ error: `${d.name} is already in your labs` }, { status: 409 });
  return NextResponse.json(
    await prisma.labVendor.update({
      where: { id: g.vendor.id },
      data: { name: d.name, contactPerson: d.contactPerson || null, phone: d.phone || null, address: d.address || null, notes: d.notes || null, isActive: d.isActive },
    })
  );
}

/** DELETE: admins only, and only a lab with no cases or payments. Otherwise turn it off. */
export async function DELETE(_req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const g = await load((await props.params).id);
  if (g.error) return g.error;
  if (!isAdmin(g.user)) return NextResponse.json({ error: "Only an admin can delete a lab" }, { status: 403 });
  const [cases, payments] = await Promise.all([
    prisma.labCase.count({ where: { vendorId: g.vendor.id } }),
    prisma.labPayment.count({ where: { vendorId: g.vendor.id } }),
  ]);
  if (cases + payments > 0) return NextResponse.json({ error: "This lab has cases or payments. Mark it not in use instead." }, { status: 409 });
  await prisma.labVendor.delete({ where: { id: g.vendor.id } });
  return NextResponse.json({ success: true });
}
