import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { canAccessPatient, canWriteClinical, isAdmin, isClinicManager } from "@/lib/access";
import { vendorOptions } from "@/lib/lab-accounts";
import { dateKey } from "@/lib/clinic-time";
import { LabCaseForm } from "@/components/lab/lab-case-form";

export default async function NewLabCasePage(props: { searchParams: Promise<{ patient?: string; appointment?: string }> }) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const user = session.user as any;
  if (!canWriteClinical(user)) redirect("/dashboard/lab-work");
  const sp = await props.searchParams;

  const patientId = Number(sp.patient);
  const patient =
    Number.isInteger(patientId) && (await canAccessPatient(user, patientId))
      ? await prisma.patient.findUnique({ where: { id: patientId }, select: { id: true, patientNo: true, name: true, phone: true } })
      : null;
  const appointmentId = Number(sp.appointment);
  const appointment =
    patient && Number.isInteger(appointmentId)
      ? await prisma.appointment.findFirst({ where: { id: appointmentId, patientId: patient.id }, select: { id: true, doctorId: true } })
      : null;
  const vendors = await vendorOptions();
  const today = dateKey();
  const week = dateKey(new Date(Date.now() + 7 * 86400_000));

  return (
    <div className="space-y-4">
      <div className="page-header">
        <h1 className="page-title">Send to lab</h1>
        <p className="page-subtitle">Record the work, the lab and when it is due back</p>
      </div>
      <LabCaseForm
        vendors={vendors}
        canAddLab={isClinicManager(user)}
        canPay={isClinicManager(user)}
        initial={{
          patient,
          doctorId: appointment ? String(appointment.doctorId) : user.userType === "doctor" ? String(user.id) : "",
          appointmentId: appointment?.id ?? null,
          vendorId: vendors.filter((x) => x.isActive).length === 1 ? String(vendors.find((x) => x.isActive)!.id) : "",
          work: "",
          teeth: "",
          shade: "",
          cost: "",
          sentDate: today,
          dueDate: week,
          instructions: "",
        }}
      />
    </div>
  );
}
