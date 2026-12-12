import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { denyPatientAccess, denyUnlessClinical } from "@/lib/access";
import { reversePayment, PaymentError } from "@/lib/ledger";

/**
 * POST /api/payments/{id}/reverse  { reason }
 * Reverses a payment recorded by mistake. Doctors and admins only: a staff
 * member must not be able to undo a collection they recorded themselves.
 */
export async function POST(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const notAllowed = denyUnlessClinical(session.user as any, "reverse a payment");
  if (notAllowed) return notAllowed;

  const paymentId = parseInt(params.id);
  const payment = await prisma.paymentTransaction.findUnique({ where: { id: paymentId }, select: { patientId: true } });
  if (!payment) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const denied = await denyPatientAccess(req, session.user as any, { patientId: payment.patientId });
  if (denied) return denied;

  const body = await req.json().catch(() => null);
  const reason = typeof body?.reason === "string" ? body.reason.slice(0, 500) : "";

  try {
    const result = await reversePayment({ paymentId, reason, userId: Number((session.user as any).id) });
    return NextResponse.json({ success: true, reversedAt: result.payment.reversedAt });
  } catch (error) {
    if (error instanceof PaymentError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Error reversing payment:", error);
    return NextResponse.json({ error: "Could not reverse the payment" }, { status: 500 });
  }
}
