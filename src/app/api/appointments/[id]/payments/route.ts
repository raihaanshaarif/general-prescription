import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { denyPatientAccess } from "@/lib/access";
import { recordBillPayment, PaymentError } from "@/lib/ledger";
import { roundCurrency } from "@/lib/ledger-calculations";

export async function GET(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const denied = await denyPatientAccess(req, session.user as any, { appointmentId: parseInt(params.id) });
  if (denied) return denied;

  const appointmentId = parseInt(params.id);

  try {
    // Every bill of this visit: the treatment plan and any investigations done here
    const bills = await prisma.bill.findMany({
      where: { appointmentId },
      include: { paymentTransactions: { orderBy: { paymentDate: "desc" } } },
    });

    const payments = bills
      .flatMap((bill) =>
        bill.paymentTransactions.map((t) => ({
          id: t.id,
          amount: t.amount,
          paymentMethod: t.paymentMethod,
          date: t.paymentDate.toISOString(),
          note: t.note || "",
          receiptNumber: t.receiptNumber,
          billNumber: bill.billNumber,
          billType: bill.treatmentType,
          reversed: !!t.reversedAt,
        }))
      )
      .sort((x, y) => (x.date < y.date ? 1 : -1));

    return NextResponse.json(payments);
  } catch (error) {
    console.error("Error fetching payments:", error);
    return NextResponse.json(
      { error: "Failed to fetch payments" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const denied = await denyPatientAccess(req, session.user as any, { appointmentId: parseInt(params.id) });
  if (denied) return denied;

  const appointmentId = parseInt(params.id);
  const body = await req.json();
  const { amount, paymentMethod, paymentDate, note, transactionRef } = body;

  if (typeof amount !== "number" || !(amount > 0)) {
    return NextResponse.json(
      { error: "Invalid amount" },
      { status: 400 }
    );
  }

  if (!paymentMethod || !["Cash", "Card", "MobileBanking", "Check", "Online"].includes(paymentMethod)) {
    return NextResponse.json(
      { error: "Invalid payment method" },
      { status: 400 }
    );
  }

  if (!paymentDate) {
    return NextResponse.json(
      { error: "Payment date is required" },
      { status: 400 }
    );
  }

  try {
    // Get appointment to find patient
    const appointment = await prisma.appointment.findUnique({
      where: { id: appointmentId },
      select: { patientId: true },
    });

    if (!appointment) {
      return NextResponse.json(
        { error: "Appointment not found" },
        { status: 404 }
      );
    }

    // The money is applied to this visit's bills: the treatment plan first, then
    // investigations done here, each up to what it still owes.
    const bills = await prisma.bill.findMany({
      where: { appointmentId, dueAmount: { gt: 0 }, billStatus: { in: ["open", "partial"] } },
      select: { id: true, dueAmount: true, treatmentType: true, createdAt: true },
    });
    bills.sort((x, y) => {
      const rank = (t: string) => (t === "treatment_plan" ? 0 : 1);
      return rank(x.treatmentType) - rank(y.treatmentType) || x.createdAt.getTime() - y.createdAt.getTime();
    });
    if (bills.length === 0) {
      return NextResponse.json({ error: "This visit has no bill with an amount due" }, { status: 404 });
    }
    const visitDue = roundCurrency(bills.reduce((sum, b) => sum + Number(b.dueAmount), 0));
    if (roundCurrency(amount) > visitDue) {
      return NextResponse.json(
        { error: `This visit owes ${visitDue.toFixed(2)}. Collect older dues from the patient's ledger or Due Collection.` },
        { status: 400 }
      );
    }

    let remaining = roundCurrency(amount);
    const receipts: { id: number; amount: number; billId: number }[] = [];
    for (const bill of bills) {
      if (remaining <= 0) break;
      const part = roundCurrency(Math.min(remaining, Number(bill.dueAmount)));
      if (part <= 0) continue;
      const result = await recordBillPayment({
        billId: bill.id,
        amount: part,
        paymentMethod,
        paymentDate,
        note,
        transactionRef,
        userId: parseInt((session.user as any).id),
      });
      receipts.push({ id: result.paymentTransaction.id, amount: part, billId: bill.id });
      remaining = roundCurrency(remaining - part);
    }

    return NextResponse.json({
      id: receipts[0]?.id,
      amount,
      paymentMethod,
      date: new Date(paymentDate).toISOString(),
      receipts,
      message: "Payment added successfully",
    });
  } catch (error) {
    if (error instanceof PaymentError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Error adding payment:", error);
    return NextResponse.json(
      { error: "Failed to add payment" },
      { status: 500 }
    );
  }
}
