import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { denyPatientAccess } from "@/lib/access";

/**
 * GET /api/patient/{id}/collection-status
 * Get collection action status and payment plan requirements
 */
export async function GET(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const denied = await denyPatientAccess(req, session.user as any, { patientId: parseInt(params.id) });
  if (denied) return denied;

  const patientId = parseInt(params.id);

  try {
    const ledger = await prisma.patientLedger.findUnique({
      where: { patientId },
      include: { bills: true },
    });

    if (!ledger) {
      return NextResponse.json(
        { error: "Patient ledger not found" },
        { status: 404 }
      );
    }

    // Get bills
    const bills = await prisma.bill.findMany({
      where: { patientId },
      orderBy: { createdAt: "desc" },
    });

    // Calculate collection metrics
    const totalDue = ledger.totalDueAmount;
    const overdueAmount = bills
      .filter((b) => b.daysOverdue > 0)
      .reduce((sum, b) => sum + b.dueAmount, 0);

    const maxOverdueDays = bills.length > 0 ? Math.max(...bills.map((b) => b.daysOverdue)) : 0;

    // Determine collection action
    let collectionAction = "none";
    let requiresPaymentPlan = false;
    let reason = "";

    // 60+ days overdue AND > 1000 BDT = requires payment plan
    if (maxOverdueDays >= 60 && totalDue > 1000) {
      requiresPaymentPlan = true;
      collectionAction = "payment-plan-required";
      reason = `${maxOverdueDays} days overdue with ${totalDue.toFixed(2)} BDT due`;
    }

    // 90+ days overdue = send to collection
    if (maxOverdueDays >= 90) {
      collectionAction = "send-to-collection";
      reason = `${maxOverdueDays} days overdue - eligible for collection`;
    }

    // 30-60 days = send reminder
    if (maxOverdueDays >= 30 && maxOverdueDays < 60) {
      collectionAction = "send-reminder";
      reason = `${maxOverdueDays} days overdue - payment reminder needed`;
    }

    return NextResponse.json({
      patientId,
      collectionAction,
      requiresPaymentPlan,
      reason,
      metrics: {
        totalDue,
        overdueAmount,
        maxOverdueDays,
        billCount: bills.length,
        overdueBillCount: bills.filter((b) => b.daysOverdue > 0).length,
      },
    });
  } catch (error) {
    console.error("Error fetching collection status:", error);
    return NextResponse.json(
      { error: "Failed to fetch collection status" },
      { status: 500 }
    );
  }
}
