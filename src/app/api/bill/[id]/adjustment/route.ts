import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { denyPatientAccess, denyUnlessClinical, isAdmin } from "@/lib/access";
import { approveAdjustment, PaymentError } from "@/lib/ledger";
import { validateAdjustmentAmount, roundCurrency } from "@/lib/ledger-calculations";
import { dateStamp } from "@/lib/clinic-time";

/**
 * POST /api/bill/{id}/adjustment
 * Request an adjustment (discount, waiver, or correction) on a bill
 * 
 * Request body:
 * {
 *   adjustmentType: "discount" | "waiver" | "correction"
 *   adjustmentAmount: number (must be > 0 and <= dueAmount)
 *   adjustmentReason: string (detailed reason for adjustment)
 *   supportingNotes?: string
 * }
 *
 * A doctor's request waits for an admin. An admin is the one who approves, so an admin's own
 * request is applied at once (otherwise a clinic with one admin could never give a discount).
 */
export async function POST(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const notAllowed = denyUnlessClinical(session.user as any, "give discounts or adjust bills");
  if (notAllowed) return notAllowed;
  const denied = await denyPatientAccess(req, session.user as any, { billId: parseInt(params.id) });
  if (denied) return denied;

  const billId = parseInt(params.id);
  const body = (await req.json().catch(() => null)) ?? {};
  const { adjustmentType, adjustmentAmount, adjustmentReason } = body;

  try {
    // Validate request data
    if (!adjustmentType || !["discount", "waiver", "correction"].includes(adjustmentType)) {
      return NextResponse.json(
        { error: "Invalid adjustment type" },
        { status: 400 }
      );
    }

    if (!adjustmentAmount || typeof adjustmentAmount !== "number" || adjustmentAmount <= 0) {
      return NextResponse.json(
        { error: "Adjustment amount must be a positive number" },
        { status: 400 }
      );
    }

    if (!adjustmentReason || adjustmentReason.trim().length === 0) {
      return NextResponse.json(
        { error: "Adjustment reason is required" },
        { status: 400 }
      );
    }

    // Fetch bill
    const bill = await prisma.bill.findUnique({
      where: { id: billId },
      include: {
        ledger: true,
        billAdjustments: {
          where: { status: "pending" },
        },
      },
    });

    if (!bill) {
      return NextResponse.json({ error: "Bill not found" }, { status: 404 });
    }

    // Check if bill is already settled
    if (bill.billStatus === "settled") {
      return NextResponse.json(
        { error: "Cannot adjust a settled bill" },
        { status: 400 }
      );
    }

    // Check if bill is already written off
    if (bill.billStatus === "written-off") {
      return NextResponse.json(
        { error: "Cannot adjust a written-off bill" },
        { status: 400 }
      );
    }

    // Check if there's already a pending adjustment
    if (bill.billAdjustments.length > 0) {
      return NextResponse.json(
        {
          error: `Bill already has a pending adjustment (${bill.billAdjustments[0].adjustmentNumber})`,
        },
        { status: 400 }
      );
    }

    // Validate adjustment amount
    try {
      validateAdjustmentAmount(adjustmentAmount, bill.dueAmount);
    } catch (error: any) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    // Generate adjustment number
    const adjustmentNumber = `ADJ-${dateStamp()}-${billId}-${Date.now()}`;

    // Create adjustment record
    const adjustment = await prisma.billAdjustment.create({
      data: {
        adjustmentNumber,
        billId,
        patientId: bill.patientId,
        ledgerId: bill.ledgerId,
        adjustmentType,
        adjustmentAmount: roundCurrency(adjustmentAmount),
        adjustmentReason,
        status: "pending",
        requestedBy: parseInt((session.user as any).id),
      },
      include: {
        bill: {
          select: {
            billNumber: true,
            treatmentDescription: true,
            dueAmount: true,
          },
        },
      },
    });

    // Create ledger audit entry for request
    // Create ledger audit entry for request
    await prisma.ledgerAudit.create({
      data: {
        ledgerId: bill.ledgerId,
        action: "adjustment-requested",
        amount: adjustmentAmount,
        previousBalance: bill.ledger.totalDueAmount,
        newBalance: bill.ledger.totalDueAmount, // Not yet applied
        relatedBillId: billId,
        relatedAdjustmentId: adjustment.id,
        performedBy: parseInt((session.user as any).id),
        details: JSON.stringify({
          billNumber: bill.billNumber,
          adjustmentType,
          adjustmentNumber,
          reason: adjustmentReason,
        }),
      },
    });

    // An admin's request needs no second person
    let status = adjustment.status;
    if (isAdmin(session.user as any)) {
      await approveAdjustment({ adjustmentId: adjustment.id, userId: parseInt((session.user as any).id), notes: "Applied by an admin" });
      status = "approved";
    }

    return NextResponse.json({
      success: true,
      applied: status === "approved",
      adjustment: {
        id: adjustment.id,
        adjustmentNumber: adjustment.adjustmentNumber,
        billNumber: adjustment.bill.billNumber,
        adjustmentType: adjustment.adjustmentType,
        adjustmentAmount: adjustment.adjustmentAmount,
        adjustmentReason: adjustment.adjustmentReason,
        status,
        requestedAt: adjustment.requestedAt,
      },
      message:
        status === "approved"
          ? `Adjustment ${adjustmentNumber} applied to the bill.`
          : `Adjustment request created (${adjustmentNumber}). Awaiting an admin's approval.`,
    });
  } catch (error) {
    if (error instanceof PaymentError) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error("Error creating adjustment request:", error);
    return NextResponse.json(
      { error: "Failed to create adjustment request" },
      { status: 500 }
    );
  }
}
