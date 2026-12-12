import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isClinicManager } from "@/lib/access";
import { getActiveChamberId } from "@/lib/active-chamber";
import { labPaymentSchema } from "@/lib/lab-vendors";
import { recordPayment } from "@/lib/lab-accounts";
import { toDay } from "@/lib/lab-cases";

/**
 * POST /api/lab-payments: money paid to a lab, for one case or many at once. It pays the chosen
 * cases first, then the oldest unpaid ones; anything over is credit for the lab's next work.
 * Doctors and admins.
 */
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const user = session.user as any;
  if (!isClinicManager(user)) return NextResponse.json({ error: "Only a doctor or admin can pay a lab" }, { status: 403 });
  const parsed = labPaymentSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid payment" }, { status: 400 });
  const d = parsed.data;

  const vendor = await prisma.labVendor.findUnique({ where: { id: d.vendorId }, select: { id: true } });
  if (!vendor) return NextResponse.json({ error: "Lab not found" }, { status: 404 });
  const chamberId = d.chamberId ?? (await getActiveChamberId());
  if (chamberId && !(await prisma.chamber.findUnique({ where: { id: chamberId }, select: { id: true } }))) {
    return NextResponse.json({ error: "Chamber not found" }, { status: 400 });
  }
  const caseIds = d.caseIds?.length
    ? (await prisma.labCase.findMany({ where: { id: { in: d.caseIds }, vendorId: d.vendorId }, select: { id: true } })).map((c) => c.id)
    : [];
  const ordered = (d.caseIds ?? []).filter((id) => caseIds.includes(id));

  const payment = await prisma.$transaction((tx) =>
    recordPayment(tx, {
      vendorId: d.vendorId,
      chamberId,
      date: toDay(d.date),
      amount: d.amount,
      method: d.method,
      reference: d.reference,
      note: d.note,
      createdBy: Number(user.id) || null,
      caseIds: ordered,
    })
  );
  return NextResponse.json(payment, { status: 201 });
}
