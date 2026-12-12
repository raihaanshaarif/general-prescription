import { getPatientDues } from "@/lib/patient-dues";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { auditView, isClinicManager } from "@/lib/access";
import { redirect } from "next/navigation";
import { getActiveChamberId } from "@/lib/active-chamber";
import { clinicDayStart, dateKey } from "@/lib/clinic-time";
import { TodayClient } from "./today-client";

export default async function TodaysAppointmentsPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  await auditView(session.user as any, "view /dashboard/appointments/today");

  const user = session.user as any;
  const chamberId = await getActiveChamberId();

  const today = dateKey();
  const todayStart = clinicDayStart(today);
  const tomorrowStart = clinicDayStart(dateKey(new Date(todayStart.getTime() + 36 * 3600 * 1000)));

  const where: any = { datetime: { gte: todayStart, lt: tomorrowStart } };
  if (chamberId) where.chamberId = chamberId;
  if (user.userType === "doctor") where.doctorId = Number(user.id);

  const appointments = await prisma.appointment.findMany({
    where,
    include: { patient: { select: { id: true, patientNo: true, name: true, phone: true } }, doctor: { select: { id: true, firstName: true, lastName: true } } },
    orderBy: [{ serial: "asc" }, { datetime: "asc" }],
  });
  const ids = appointments.map((a) => a.id);

  const [dues, bills, payments] = await Promise.all([
    getPatientDues(appointments.map((a) => a.patientId)),
    prisma.bill.findMany({ where: { appointmentId: { in: ids } }, select: { id: true, appointmentId: true, dueAmount: true } }),
    prisma.paymentTransaction.findMany({
      where: { reversedAt: null, paymentDate: { gte: todayStart, lt: tomorrowStart }, bill: { appointmentId: { in: ids } } },
      select: { amount: true, billId: true },
    }),
  ]);
  const billAppt = new Map(bills.map((b) => [b.id, b.appointmentId]));
  const collected = new Map<number, number>();
  for (const p of payments) {
    const a = billAppt.get(p.billId);
    if (a) collected.set(a, (collected.get(a) ?? 0) + Number(p.amount));
  }
  const visitDue = new Map<number, number>();
  for (const b of bills) if (b.appointmentId) visitDue.set(b.appointmentId, (visitDue.get(b.appointmentId) ?? 0) + Number(b.dueAmount));

  return (
    <TodayClient
      dateLabel={new Date(`${today}T12:00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
      showMoney={isClinicManager(user) || user.userType === "staff" || user.userType === "supervisor"}
      canOpenPrescription={isClinicManager(user)}
      rows={appointments.map((a) => ({
        id: a.id,
        serial: a.serial,
        datetime: a.datetime.toISOString(),
        patientId: a.patient.id,
        patientNo: a.patient.patientNo,
        patientName: a.patient.name,
        patientPhone: a.patient.phone || "",
        patientDue: dues[a.patientId] ?? 0,
        doctorId: a.doctor.id,
        doctorName: `${a.doctor.firstName} ${a.doctor.lastName}`.trim(),
        visitType: a.visitType,
        status: a.status,
        collectedToday: collected.get(a.id) ?? 0,
        visitDue: visitDue.get(a.id) ?? 0,
      }))}
    />
  );
}
