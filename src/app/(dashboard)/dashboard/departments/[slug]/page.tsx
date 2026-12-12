import { PagedBody } from "@/components/pagination";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { auditView } from "@/lib/access";
import { redirect } from "next/navigation";
import Link from "next/link";
import { formatDateTime } from "@/lib/utils";

const DEPARTMENT_NAMES: Record<string, string> = {
  prosthodontics: "Prosthodontics",
  orthodontics: "Orthodontics",
  endodontics: "Endodontics",
  conservative: "Conservative Dentistry",
  oms: "Oral & Maxillofacial Surgery",
  pediatrics: "Pediatric Dentistry",
  periodontics: "Periodontics",
};

export default async function DepartmentPage(
  props: {
    params: Promise<{ slug: string }>;
  }
) {
  const params = await props.params;
  const session = await auth();
  if (!session?.user) redirect("/login");
  await auditView(session.user as any, `view /dashboard/departments/${params.slug}`);

  const departmentName = DEPARTMENT_NAMES[params.slug] || params.slug;

  // Find appointments that have this department assigned
  const appointments = await prisma.appointment.findMany({
    where: {
      department: { has: departmentName },
    },
    include: {
      patient: true,
      doctor: true,
    },
    orderBy: { datetime: "desc" },
  });

  return (
    <div className="space-y-4">
      <div className="page-header">
        <h1 className="page-title">{departmentName}</h1>
        <span className="badge bg-primary-100 text-primary-700 dark:bg-slate-900 dark:text-primary-400">
          {appointments.length} cases
        </span>
      </div>

      <div className="card">
        <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">
          Appointments assigned to the {departmentName} department. Assign
          departments from the appointment prescription editor.
        </p>
      </div>

      <div className="card p-0">
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Appointment</th>
                <th>Patient</th>
                <th>Doctor</th>
                <th>Date</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <PagedBody>
              {appointments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-8 text-slate-400 dark:text-slate-400">
                    No appointments in this department yet
                  </td>
                </tr>
              ) : (
                appointments.map((apt) => (
                  <tr key={apt.id}>
                    <td className="font-medium">APPN-{apt.appointmentNo}</td>
                    <td>
                      <Link
                        href={`/dashboard/patients/${apt.patientId}`}
                        className="text-primary-600 dark:text-primary-400 hover:underline"
                      >
                        {apt.patient.name}
                      </Link>
                      <span className="ml-1.5 whitespace-nowrap font-mono text-[11px] font-normal text-slate-500 dark:text-slate-400">PIDN-{apt.patient.patientNo}</span>
                    </td>
                    <td>
                      {apt.doctor.firstName} {apt.doctor.lastName}
                    </td>
                    <td>{formatDateTime(apt.datetime)}</td>
                    <td>
                      <span
                        className={`badge ${
                          apt.status === "Pending"
                            ? "badge-pending"
                            : apt.status === "Completed"
                            ? "badge-completed"
                            : "badge-confirmed"
                        }`}
                      >
                        {apt.status}
                      </span>
                    </td>
                    <td>
                      <Link
                        href={`/dashboard/appointments/${apt.id}`}
                        className="text-primary-600 dark:text-primary-400 hover:underline text-sm"
                      >
                        View
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </PagedBody>
          </table>
        </div>
      </div>
    </div>
  );
}
