import { parseSearch } from "@/lib/search";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { auditView } from "@/lib/access";
import { redirect } from "next/navigation";
import { getActiveChamberId } from "@/lib/active-chamber";
import { getPatientDues } from "@/lib/patient-dues";
import { AppointmentListClient } from "./appointment-list-client";

export default async function AppointmentsPage(
  props: {
    searchParams: Promise<{ page?: string; limit?: string; q?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const session = await auth();
  if (!session?.user) redirect("/login");
  await auditView(session.user as any, "view /dashboard/appointments");

  const user = session.user as any;
  const chamberId = await getActiveChamberId();
  const page = Math.max(1, parseInt(searchParams.page || "1"));
  const limit = Math.max(1, Math.min(100, parseInt(searchParams.limit || "30")));

  let where: any = {};
  if (chamberId) where.chamberId = chamberId;
  if (user.userType === "doctor") where.doctorId = user.id;


  const search = parseSearch(searchParams.q);
  if (search.text) {
    const contains = { contains: search.text, mode: "insensitive" as const };
    where = {
      AND: [
        where,
        {
          OR: [
            ...(search.id !== null && search.kind !== "appointment" ? [{ patient: { patientNo: search.id } }] : []),
            ...(search.id !== null && search.kind !== "patient" ? [{ appointmentNo: search.id }] : []),
            ...(search.kind === "patient" || search.kind === "appointment"
              ? []
              : [
                  { patient: { name: contains } },
                  { patient: { phone: { contains: search.text } } },
                  { doctor: { firstName: contains } },
                  { doctor: { lastName: contains } },
                ]),
          ],
        },
      ],
    };
  }

  const [appointments, totalCount] = await Promise.all([
    prisma.appointment.findMany({
      where,
      include: { patient: true, doctor: true },
      orderBy: { datetime: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.appointment.count({ where }),
  ]);

  const dues = await getPatientDues(appointments.map((a) => a.patientId));

  return (
    <AppointmentListClient
      appointments={appointments.map((a) => ({
        id: a.id,
        appointmentNo: a.appointmentNo,
        patientName: a.patient.name,
        patientId: a.patientId,
        patientNo: a.patient.patientNo,
        patientPhone: a.patient.phone || "",
        doctorName: `${a.doctor.firstName} ${a.doctor.lastName}`,
        datetime: a.datetime.toISOString(),
        visitType: a.visitType,
        serial: a.serial,
        patientDue: dues[a.patientId] ?? 0,
        status: a.status,
      }))}
      query={search.text}
      totalCount={totalCount}
      page={page}
      limit={limit}
    />
  );
}
