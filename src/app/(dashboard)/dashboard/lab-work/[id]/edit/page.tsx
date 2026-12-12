import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { canAccessPatient, canWriteClinical, isAdmin, isClinicManager } from "@/lib/access";
import { vendorOptions } from "@/lib/lab-accounts";
import { dateKey } from "@/lib/clinic-time";
import { LabCaseForm } from "@/components/lab/lab-case-form";

export default async function EditLabCasePage(props: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const user = session.user as any;
  if (!canWriteClinical(user)) redirect("/dashboard/lab-work");
  const id = Number((await props.params).id);
  const c = Number.isInteger(id)
    ? await prisma.labCase.findUnique({ where: { id }, include: { patient: { select: { id: true, patientNo: true, name: true, phone: true } } } })
    : null;
  if (!c || !(await canAccessPatient(user, c.patientId))) notFound();
  const vendors = await vendorOptions();

  return (
    <div className="space-y-4">
      <div className="page-header">
        <h1 className="page-title">Edit LAB-{c.caseNo}</h1>
        <p className="page-subtitle">Correct the details. A changed price updates what is owed to the lab.</p>
      </div>
      <LabCaseForm
        vendors={vendors}
        canAddLab={isClinicManager(user)}
        canPay={isClinicManager(user)}
        initial={{
          id: c.id,
          patient: c.patient,
          doctorId: String(c.doctorId),
          appointmentId: c.appointmentId,
          vendorId: String(c.vendorId),
          work: c.work,
          teeth: c.teeth,
          shade: c.shade ?? "",
          cost: String(Number(c.cost)),
          sentDate: dateKey(c.sentDate),
          dueDate: c.dueDate ? dateKey(c.dueDate) : "",
          instructions: c.instructions ?? "",
        }}
      />
    </div>
  );
}
