import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { denyPatientAccess } from "@/lib/access";

/**
 * GET /api/patient/{id}/ledger
 * Fetch complete patient financial ledger with all bills and recent transactions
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
    const patient = await prisma.patient.findUnique({
      where: { id: patientId },
      select: { id: true },
    });

    if (!patient) {
      return NextResponse.json(
        { error: "Patient not found" },
        { status: 404 }
      );
    }

    const ledger = await prisma.patientLedger.upsert({
      where: { patientId },
      update: {},
      create: { patientId },
      include: {
        patient: {
          select: {
            id: true,
            name: true,
            phone: true,
            email: true,
          },
        },
      },
    });

    // Fetch all bills for this patient
    const bills = await prisma.bill.findMany({
      where: { patientId },
      orderBy: { createdAt: "desc" },
      include: {
        paymentTransactions: {
          orderBy: { createdAt: "desc" },
          take: 5, // Last 5 payments per bill
        },
      },
    });

    const appointmentIds = [...new Set(bills.map((bill) => bill.appointmentId).filter(Boolean) as number[])];
    const prescriptions = appointmentIds.length
      ? await prisma.prescription.findMany({
          where: { appointmentId: { in: appointmentIds } },
          select: { id: true, appointmentId: true },
        })
      : [];
    const prescriptionMap = new Map(
      prescriptions.map((prescription) => [prescription.appointmentId, prescription.id])
    );

    // Fetch recent payments (last 10)
    const recentPayments = await prisma.paymentTransaction.findMany({
      where: { patientId },
      orderBy: { paymentDate: "desc" },
      take: 10,
      include: {
        bill: {
          select: {
            billNumber: true,
            treatmentDescription: true,
          },
        },
      },
    });

    // Fetch pending adjustments
    const pendingAdjustments = await prisma.billAdjustment.findMany({
      where: {
        patientId,
        status: "pending",
      },
      orderBy: { requestedAt: "desc" },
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

    // Fetch active write-offs (for reference)
    const writeOffs = await prisma.writeOff.findMany({
      where: { patientId },
      orderBy: { createdAt: "desc" },
      take: 5,
    });

    return NextResponse.json({
      ledger: {
        id: ledger.id,
        patientId: ledger.patientId,
        patientName: ledger.patient.name,
        patientPhone: ledger.patient.phone,
        patientEmail: ledger.patient.email,
        totalBilledAmount: ledger.totalBilledAmount,
        totalPaidAmount: ledger.totalPaidAmount,
        totalWrittenOffAmount: ledger.totalWrittenOffAmount,
        totalDueAmount: ledger.totalDueAmount,
        accountStatus: ledger.accountStatus,
        suspensionReason: ledger.suspensionReason,
        suspendedUntil: ledger.suspendedUntil,
        lastReminderSentAt: ledger.lastReminderSentAt,
        createdAt: ledger.createdAt,
        updatedAt: ledger.updatedAt,
      },
      bills: bills.map((bill) => ({
        id: bill.id,
        billNumber: bill.billNumber,
        appointmentId: bill.appointmentId,
        prescriptionId: bill.appointmentId ? prescriptionMap.get(bill.appointmentId) ?? null : null,
        treatmentType: bill.treatmentType,
        treatmentDescription: bill.treatmentDescription,
        treatmentStatus: bill.treatmentStatus,
        subtotal: bill.subtotal,
        discountType: bill.discountType,
        discountValue: bill.discountValue,
        netAmount: bill.netAmount,
        paidAmount: bill.paidAmount,
        dueAmount: bill.dueAmount,
        billStatus: bill.billStatus,
        isOverdue: bill.isOverdue,
        daysOverdue: bill.daysOverdue,
        createdAt: bill.createdAt,
        settledAt: bill.settledAt,
        recentPayments: bill.paymentTransactions.map((p) => ({
          id: p.id,
          amount: p.amount,
          paymentMethod: p.paymentMethod,
          paymentDate: p.paymentDate,
          reversed: !!p.reversedAt,
        })),
      })),
      recentPayments: recentPayments.map((p) => ({
        id: p.id,
        receiptNumber: p.receiptNumber,
        billNumber: p.bill.billNumber,
        amount: p.amount,
        paymentMethod: p.paymentMethod,
        paymentDate: p.paymentDate,
        reversed: !!p.reversedAt,
        reversalReason: p.reversalReason,
      })),
      pendingAdjustments: pendingAdjustments.map((adj) => ({
        id: adj.id,
        adjustmentNumber: adj.adjustmentNumber,
        billNumber: adj.bill.billNumber,
        treatmentDescription: adj.bill.treatmentDescription,
        adjustmentType: adj.adjustmentType,
        adjustmentAmount: adj.adjustmentAmount,
        adjustmentReason: adj.adjustmentReason,
        status: adj.status,
        requestedAt: adj.requestedAt,
      })),
      writeOffs: writeOffs.map((wo) => ({
        id: wo.id,
        writeOffNumber: wo.writeOffNumber,
        totalAmount: wo.totalAmount,
        reason: wo.reason,
        category: wo.category,
        approvedAt: wo.approvedAt,
      })),
    });
  } catch (error) {
    console.error("Error fetching patient ledger:", error);
    return NextResponse.json(
      { error: "Failed to fetch patient ledger" },
      { status: 500 }
    );
  }
}
