import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { denyPatientAccess } from "@/lib/access";

/**
 * GET /api/patient/{id}/account-health
 * Get account health score and violations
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
    });

    if (!ledger) {
      return NextResponse.json(
        { error: "Patient ledger not found" },
        { status: 404 }
      );
    }

    // Calculate health metrics
    const totalBilled = ledger.totalBilledAmount;
    const totalDue = ledger.totalDueAmount;
    const totalPaid = ledger.totalPaidAmount;

    // Payment ratio (0-100)
    const paymentRatio =
      totalBilled > 0 ? (totalPaid / totalBilled) * 100 : 100;

    // Account health score (0-100)
    let healthScore = 100;
    const violations: string[] = [];

    // Deductions
    if (totalDue > totalBilled * 0.1) {
      healthScore -= 20;
      violations.push("High outstanding balance");
    }
    if (paymentRatio < 50 && totalBilled > 0) {
      healthScore -= 15;
      violations.push("Low payment rate");
    }
    if (ledger.accountStatus === "suspended") {
      healthScore -= 30;
      violations.push("Account suspended");
    }

    // Check if overdue
    const bills = await prisma.bill.findMany({
      where: { patientId, daysOverdue: { gt: 0 } },
    });

    let maxOverdueDays = 0;
    if (bills.length > 0) {
      maxOverdueDays = Math.max(...bills.map((b) => b.daysOverdue));
      if (maxOverdueDays > 30) {
        healthScore -= 25;
        violations.push(`${maxOverdueDays} days overdue`);
      }
    }

    return NextResponse.json({
      patientId,
      healthScore: Math.max(0, healthScore),
      paymentRatio: Math.round(paymentRatio),
      accountStatus: ledger.accountStatus,
      violations,
      metrics: {
        totalBilled,
        totalPaid,
        totalDue,
        maxOverdueDays,
      },
    });
  } catch (error) {
    console.error("Error fetching account health:", error);
    return NextResponse.json(
      { error: "Failed to fetch account health" },
      { status: 500 }
    );
  }
}
