import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { denyPatientAccess } from "@/lib/access";
import { roundCurrency } from "@/lib/ledger-calculations";
import { recordBillPayment, PaymentError } from "@/lib/ledger";

/**
 * POST /api/bill/{id}/payment
 * Record a payment against a bill
 * 
 * Request body:
 * {
 *   amount: number (must be > 0 and <= dueAmount)
 *   paymentMethod: "Cash" | "Card" | "MobileBanking" | "Check" | "Online"
 *   paymentDate: string (ISO date)
 *   note?: string
 *   transactionRef?: string (check number, online ID, etc)
 * }
 */
export async function POST(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const denied = await denyPatientAccess(req, session.user as any, { billId: parseInt(params.id) });
  if (denied) return denied;

  const billId = parseInt(params.id);
  const body = await req.json();
  const { amount, paymentMethod, paymentDate, note, transactionRef } = body;

  try {
    // Validate request data
    if (!amount || typeof amount !== "number" || amount <= 0) {
      return NextResponse.json(
        { error: "Amount must be a positive number" },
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

    const result = await recordBillPayment({
      billId,
      amount,
      paymentMethod,
      paymentDate,
      note,
      transactionRef,
      userId: parseInt((session.user as any).id),
    });

    return NextResponse.json({
      success: true,
      payment: {
        id: result.paymentTransaction.id,
        receiptNumber: result.paymentTransaction.receiptNumber,
        amount: result.paymentTransaction.amount,
        paymentMethod: result.paymentTransaction.paymentMethod,
        paymentDate: result.paymentTransaction.paymentDate,
      },
      updatedBill: {
        id: result.updatedBill.id,
        billNumber: result.updatedBill.billNumber,
        paidAmount: result.updatedBill.paidAmount,
        dueAmount: result.updatedBill.dueAmount,
        billStatus: result.updatedBill.billStatus,
      },
      updatedLedger: {
        totalPaidAmount: result.updatedLedger.totalPaidAmount,
        totalDueAmount: result.updatedLedger.totalDueAmount,
      },
      message: `Payment of ${roundCurrency(amount).toFixed(2)} recorded successfully`,
    });
  } catch (error) {
    if (error instanceof PaymentError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Error recording payment:", error);
    return NextResponse.json(
      { error: "Failed to record payment" },
      { status: 500 }
    );
  }
}
