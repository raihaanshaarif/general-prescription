import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { denyPatientAccess } from "@/lib/access";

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
    // Get the appointment to find patient
    const appointment = await prisma.appointment.findUnique({
      where: { id: appointmentId },
      select: { patientId: true },
    });

    if (!appointment) {
      return NextResponse.json({ error: "Appointment not found" }, { status: 404 });
    }

    const [bills, visitBills] = await Promise.all([
      prisma.bill.findMany({
        where: { patientId: appointment.patientId, billStatus: { in: ["open", "partial"] } },
        select: { appointmentId: true, dueAmount: true },
      }),
      prisma.bill.findMany({
        where: { appointmentId },
        select: { id: true, billNumber: true, treatmentType: true, netAmount: true, paidAmount: true, dueAmount: true },
        orderBy: { id: "asc" },
      }),
    ]);

    const patientTotalDue = bills.reduce((sum, bill) => sum + bill.dueAmount, 0);
    const currentAppointmentDue = bills
      .filter((bill) => bill.appointmentId === appointmentId)
      .reduce((sum, bill) => sum + bill.dueAmount, 0);

    const previousDue = Math.max(0, patientTotalDue - currentAppointmentDue);

    return NextResponse.json({ previousDue, visitBills });
  } catch (error) {
    console.error("Error calculating previous due:", error);
    return NextResponse.json(
      { error: "Failed to calculate previous due" },
      { status: 500 }
    );
  }
}
