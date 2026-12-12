import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/access";
import { labPricesSchema } from "@/lib/lab-vendors";
import { roundCurrency } from "@/lib/ledger-calculations";

/**
 * PUT /api/lab-vendors/[id]/prices {prices: [{work, price}]}: replace a lab's price list.
 * Admins only. The prices fill in the cost of new work; existing cases keep theirs.
 */
export async function PUT(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isAdmin(session.user as any)) return NextResponse.json({ error: "Only an admin can change a lab's prices" }, { status: 403 });
  const id = Number((await props.params).id);
  const vendor = Number.isInteger(id) ? await prisma.labVendor.findUnique({ where: { id }, select: { id: true } }) : null;
  if (!vendor) return NextResponse.json({ error: "Lab not found" }, { status: 404 });
  const parsed = labPricesSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid prices" }, { status: 400 });
  await prisma.$transaction(async (tx) => {
    await tx.labVendorPrice.deleteMany({ where: { vendorId: id } });
    if (parsed.data.prices.length > 0) {
      await tx.labVendorPrice.createMany({ data: parsed.data.prices.map((p) => ({ vendorId: id, work: p.work, price: roundCurrency(p.price) })) });
    }
  });
  return NextResponse.json({ success: true });
}
