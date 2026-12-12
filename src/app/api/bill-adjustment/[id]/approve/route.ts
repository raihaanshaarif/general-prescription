import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { roundCurrency } from "@/lib/ledger-calculations";
import { isAdmin } from "@/lib/access";
import { approveAdjustment, PaymentError } from "@/lib/ledger";

/**
 * PUT /api/bill-adjustment/{id}/approve
 * Approve a pending adjustment and apply it to the bill
 * 
 * Request body:
 * {
 *   approvalNotes?: string
 * }
 */
export async function PUT(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isAdmin(session.user as any)) {
    return NextResponse.json({ error: "Only an admin can approve or reject adjustments" }, { status: 403 });
  }

  const adjustmentId = parseInt(params.id);
  const body = await req.json().catch(() => ({}));
  const { approvalNotes } = body ?? {};

  try {
    // Fetch adjustment
    const adjustment = await prisma.billAdjustment.findUnique({
      where: { id: adjustmentId },
      include: {
        bill: {
          include: {
            ledger: true,
          },
        },
        ledger: true,
      },
    });

    if (!adjustment) {
      return NextResponse.json(
        { error: "Adjustment not found" },
        { status: 404 }
      );
    }

    // Check if adjustment is pending
    if (adjustment.status !== "pending") {
      return NextResponse.json(
        {
          error: `Cannot approve adjustment with status: ${adjustment.status}`,
        },
        { status: 400 }
      );
    }

    if (adjustment.requestedBy === parseInt((session.user as any).id)) {
      return NextResponse.json(
        { error: "You cannot approve your own adjustment request" },
        { status: 403 }
      );
    }

    // Check if bill still exists and is in valid state
    if (adjustment.bill.billStatus === "written-off") {
      return NextResponse.json(
        { error: "Cannot approve adjustment on written-off bill" },
        { status: 400 }
      );
    }

    const userId = parseInt((session.user as any).id);
    const result = await approveAdjustment({ adjustmentId, userId, notes: approvalNotes });

    return NextResponse.json({
      success: true,
      adjustment: {
        id: result.adjustment.id,
        adjustmentNumber: result.adjustment.adjustmentNumber,
        status: result.adjustment.status,
        approvedAt: result.adjustment.approvedAt,
      },
      updatedBill: {
        billNumber: result.bill.billNumber,
        dueAmount: result.bill.dueAmount,
        billStatus: result.bill.billStatus,
      },
      updatedLedger: {
        totalDueAmount: result.ledger.totalDueAmount,
      },
      message: `Adjustment ${adjustment.adjustmentNumber} approved. Bill due amount reduced by ${roundCurrency(adjustment.adjustmentAmount).toFixed(2)}.`,
    });
  } catch (error) {
    if (error instanceof PaymentError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Error approving adjustment:", error);
    return NextResponse.json(
      { error: "Failed to approve adjustment" },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/bill-adjustment/{id}/approve
 * Reject a pending adjustment (soft delete)
 * 
 * Request body:
 * {
 *   rejectionReason: string
 * }
 */
export async function DELETE(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isAdmin(session.user as any)) {
    return NextResponse.json({ error: "Only an admin can approve or reject adjustments" }, { status: 403 });
  }

  const adjustmentId = parseInt(params.id);
  const body = await req.json().catch(() => ({}));
  const { rejectionReason } = body ?? {};

  try {
    // Fetch adjustment
    const adjustment = await prisma.billAdjustment.findUnique({
      where: { id: adjustmentId },
      include: {
        ledger: true,
      },
    });

    if (!adjustment) {
      return NextResponse.json(
        { error: "Adjustment not found" },
        { status: 404 }
      );
    }

    // Check if adjustment is pending
    if (adjustment.status !== "pending") {
      return NextResponse.json(
        {
          error: `Cannot reject adjustment with status: ${adjustment.status}`,
        },
        { status: 400 }
      );
    }

    if (!rejectionReason || rejectionReason.trim().length === 0) {
      return NextResponse.json(
        { error: "Rejection reason is required" },
        { status: 400 }
      );
    }

    // Update adjustment status to rejected
    const rejected = await prisma.billAdjustment.updateMany({
      where: { id: adjustmentId, status: "pending" },
      data: {
        status: "rejected",
        approvedBy: parseInt((session.user as any).id),
        approvedAt: new Date(),
        approvalNotes: rejectionReason,
      },
    });
    if (rejected.count === 0) {
      return NextResponse.json({ error: "Adjustment is no longer pending" }, { status: 400 });
    }
    const updatedAdjustment = { ...adjustment, status: "rejected" };

    // Create ledger audit entry for rejection
    await prisma.ledgerAudit.create({
      data: {
        ledgerId: adjustment.ledgerId,
        action: "adjustment-rejected",
        amount: adjustment.adjustmentAmount,
        previousBalance: adjustment.ledger.totalDueAmount,
        newBalance: adjustment.ledger.totalDueAmount, // No change for rejection
        relatedBillId: adjustment.billId,
        relatedAdjustmentId: adjustment.id,
        performedBy: parseInt((session.user as any).id),
        details: JSON.stringify({
          adjustmentNumber: adjustment.adjustmentNumber,
          rejectionReason,
        }),
      },
    });

    return NextResponse.json({
      success: true,
      adjustment: {
        id: updatedAdjustment.id,
        adjustmentNumber: updatedAdjustment.adjustmentNumber,
        status: updatedAdjustment.status,
      },
      message: `Adjustment ${adjustment.adjustmentNumber} rejected.`,
    });
  } catch (error) {
    console.error("Error rejecting adjustment:", error);
    return NextResponse.json(
      { error: "Failed to reject adjustment" },
      { status: 500 }
    );
  }
}
