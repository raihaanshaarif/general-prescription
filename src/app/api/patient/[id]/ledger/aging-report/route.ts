import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { denyPatientAccess } from "@/lib/access";
import { categorizeAging } from "@/lib/ledger-calculations";

/**
 * GET /api/patient/{id}/ledger/aging-report
 * Generate aging report for a patient's outstanding bills
 * Categorizes bills by age: current, 30days, 30to60days, 60to90days, over90days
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
    // Fetch patient
    const patient = await prisma.patient.findUnique({
      where: { id: patientId },
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
      },
    });

    if (!patient) {
      return NextResponse.json({ error: "Patient not found" }, { status: 404 });
    }

    // Fetch all open/partial bills
    const bills = await prisma.bill.findMany({
      where: {
        patientId,
        billStatus: { in: ["open", "partial"] },
      },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        billNumber: true,
        treatmentDescription: true,
        treatmentType: true,
        createdAt: true,
        dueAmount: true,
        daysOverdue: true,
        isOverdue: true,
      },
    });

    // Categorize bills by aging
    const agingCategories: Record<string, { description: string; bills: any[]; totalDue: number }> = {
      current: { description: "Current (0 days)", bills: [], totalDue: 0 },
      "30days": { description: "30+ days", bills: [], totalDue: 0 },
      "30to60days": { description: "30-60 days", bills: [], totalDue: 0 },
      "60to90days": { description: "60-90 days", bills: [], totalDue: 0 },
      "over90days": { description: "Over 90 days", bills: [], totalDue: 0 },
    };

    bills.forEach((bill) => {
      const category = categorizeAging(bill.daysOverdue);
      const categoryData = agingCategories[category as keyof typeof agingCategories];

      if (categoryData) {
        categoryData.bills.push({
          id: bill.id,
          billNumber: bill.billNumber,
          treatmentDescription: bill.treatmentDescription,
          treatmentType: bill.treatmentType,
          createdAt: bill.createdAt,
          dueAmount: bill.dueAmount,
          daysOverdue: bill.daysOverdue,
          isOverdue: bill.isOverdue,
        });
        categoryData.totalDue += bill.dueAmount;
      }
    });

    // Calculate summary
    const totalOutstanding = Object.values(agingCategories).reduce(
      (sum, cat) => sum + cat.totalDue,
      0
    );

    const overdue = Object.values(agingCategories)
      .slice(1) // Exclude current
      .reduce((sum, cat) => sum + cat.totalDue, 0);

    return NextResponse.json({
      patient: {
        id: patient.id,
        name: patient.name,
        phone: patient.phone,
        email: patient.email,
      },
      summary: {
        totalOutstanding: Math.round(totalOutstanding * 100) / 100,
        overdue: Math.round(overdue * 100) / 100,
        overdue_percentage:
          totalOutstanding > 0
            ? Math.round((overdue / totalOutstanding) * 100 * 10) / 10
            : 0,
        billCount: bills.length,
        overdueCount: bills.filter((b) => b.isOverdue).length,
      },
      agingReport: {
        current: agingCategories.current,
        "30days": agingCategories["30days"],
        "30to60days": agingCategories["30to60days"],
        "60to90days": agingCategories["60to90days"],
        over90days: agingCategories.over90days,
      },
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Error generating aging report:", error);
    return NextResponse.json(
      { error: "Failed to generate aging report" },
      { status: 500 }
    );
  }
}
