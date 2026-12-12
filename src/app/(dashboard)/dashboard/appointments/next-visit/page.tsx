import { PagedBody } from "@/components/pagination";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { auditView } from "@/lib/access";
import { redirect } from "next/navigation";
import { getActiveChamberId } from "@/lib/active-chamber";
import Link from "next/link";
import { formatDateTime } from "@/lib/utils";

export default async function NextVisitListPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  await auditView(session.user as any, "view /dashboard/appointments/next-visit");

  const chamberId = await getActiveChamberId();

  // Get prescriptions with next visit dates, scoped to active chamber
  const prescriptions = await prisma.prescription.findMany({
    where: {
      nextVisitDate: { not: null, gte: new Date() },
      ...(chamberId ? { appointment: { chamberId } } : {}),
    },
    include: {
      appointment: {
        include: { patient: true, doctor: true, chamber: true },
      },
    },
    orderBy: { nextVisitDate: "asc" },
  });

  return (
    <div className="space-y-4">
      <h1 className="page-title">Next Visit List</h1>

      <div className="card p-0">
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Patient</th>
                <th>Doctor</th>
                <th>Last Visit</th>
                <th>Next Visit Date</th>
                <th>Actions</th>
              </tr>
            </thead>
            <PagedBody>
              {prescriptions.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center py-8 text-slate-400 dark:text-slate-400">
                    No upcoming visits scheduled
                  </td>
                </tr>
              ) : (
                prescriptions.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <Link
                        href={`/dashboard/patients/${p.appointment.patientId}`}
                        className="text-primary-600 dark:text-primary-400 hover:underline font-medium"
                      >
                        {p.appointment.patient.name}
                      </Link>
                      <span className="ml-1.5 whitespace-nowrap font-mono text-[11px] font-normal text-slate-500 dark:text-slate-400">PIDN-{p.appointment.patient.patientNo}</span>
                    </td>
                    <td>
                      {p.appointment.doctor.firstName}{" "}
                      {p.appointment.doctor.lastName}
                    </td>
                    <td>{formatDateTime(p.appointment.datetime)}</td>
                    <td className="font-medium text-emerald-700 dark:text-emerald-300">
                      {p.nextVisitDate
                        ? formatDateTime(p.nextVisitDate)
                        : "-"}
                    </td>
                    <td>
                      <Link
                        href={`/dashboard/appointments/${p.appointmentId}`}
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
