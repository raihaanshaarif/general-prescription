import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isClinicManager } from "@/lib/access";
import { labVendorSchema } from "@/lib/lab-vendors";
import { vendorTotals } from "@/lib/lab-accounts";

/** GET /api/lab-vendors: the clinic's labs with their price lists and what is owed to each. */
export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const vendors = await prisma.labVendor.findMany({
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
    include: { prices: { orderBy: { work: "asc" }, select: { work: true, price: true } } },
  });
  const totals = isClinicManager(session.user as any) ? await vendorTotals() : new Map();
  return NextResponse.json(
    vendors.map((v) => ({ ...v, prices: v.prices.map((p) => ({ work: p.work, price: Number(p.price) })), totals: totals.get(v.id) ?? null }))
  );
}

/** POST /api/lab-vendors: add a lab. Doctors and admins. */
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isClinicManager(session.user as any)) return NextResponse.json({ error: "Only a doctor or admin can add a lab" }, { status: 403 });
  const parsed = labVendorSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid lab" }, { status: 400 });
  const d = parsed.data;
  if (await prisma.labVendor.findFirst({ where: { name: { equals: d.name, mode: "insensitive" } }, select: { id: true } })) {
    return NextResponse.json({ error: `${d.name} is already in your labs` }, { status: 409 });
  }
  const vendor = await prisma.labVendor.create({
    data: { name: d.name, contactPerson: d.contactPerson || null, phone: d.phone || null, address: d.address || null, notes: d.notes || null, isActive: d.isActive },
  });
  return NextResponse.json(vendor, { status: 201 });
}
