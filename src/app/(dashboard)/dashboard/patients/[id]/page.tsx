import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { canViewPatientPage, canWriteClinical } from "@/lib/access";
import { redirect, notFound } from "next/navigation";
import { PatientProfileClient } from "./patient-profile-client";
import { getPatientTimeline } from "@/lib/patient-timeline";

export default async function PatientProfilePage(
  props: {
    params: Promise<{ id: string }>;
  }
) {
  const params = await props.params;
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!(await canViewPatientPage(session.user as any, parseInt(params.id), "view patient profile"))) notFound();

  const patient = await prisma.patient.findUnique({
    where: { id: parseInt(params.id) },
    include: {
      appointments: {
        include: { doctor: { select: { id: true, firstName: true, lastName: true, designation: true } }, prescription: true },
        orderBy: { datetime: "desc" },
      },
      patientLedger: true,
    },
  });

  if (!patient) notFound();
  const timeline = await getPatientTimeline(patient.id);

  // Calculate totals
  const totalBill = patient.patientLedger?.totalBilledAmount || 0;
  const totalPaid = patient.patientLedger?.totalPaidAmount || 0;
  const totalDue = patient.patientLedger?.totalDueAmount || 0;

  return (
    <PatientProfileClient
      canSendToLab={canWriteClinical(session.user as any)}
      patient={{
        id: patient.id,
        patientNo: patient.patientNo,
        name: patient.name,
        phone: patient.phone || "",
        email: patient.email || "",
        gender: patient.gender || "",
        dob: patient.dob?.toISOString() || "",
        bloodGroup: patient.bloodGroup || "",
        address: patient.address || "",
        occupation: patient.occupation || "",
        createdAt: patient.createdAt.toISOString(),
      }}
      appointments={patient.appointments.map((a) => ({
        id: a.id,
        doctorName: `${a.doctor.firstName} ${a.doctor.lastName}`,
        datetime: a.datetime.toISOString(),
        status: a.status,
        hasPrescription: !!a.prescription,
      }))}
      financials={{ totalBill, totalPaid, totalDue }}
      timeline={timeline}
    />
  );
}
