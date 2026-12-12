import { PagedBody } from "@/components/pagination";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { auditView, patientScope } from "@/lib/access";
import { redirect } from "next/navigation";
import { getActiveChamberId } from "@/lib/active-chamber";
import Link from "next/link";
import { formatDateTime } from "@/lib/utils";
import { effectiveStatus, TREATMENT_STATUS_LABEL } from "@/lib/tooth-history";
import type { TreatmentStatus } from "@/lib/types";
import { parseReportFilters, type ReportSearch } from "@/lib/report-filters";
import { ReportFilterBar } from "@/components/reports/report-filter-bar";
import { ReportExport } from "@/components/reports/report-export";

const STATUS_BADGE: Record<TreatmentStatus, string> = {
  completed: "badge-completed",
  in_progress: "badge-info",
  planned: "badge-pending",
  discontinued: "badge-cancelled",
};

type Item = { label: string; status: TreatmentStatus };

/** Treatments on the chart, each with its status. Diagnosis-only records have no treatment and are left out. */
function treatments(plans: unknown): Item[] {
  if (!Array.isArray(plans)) return [];
  const items: Item[] = [];
  for (const plan of plans) {
    if (typeof plan === "string") {
      if (plan.trim()) items.push({ label: plan.trim(), status: "completed" });
      continue;
    }
    if (!plan || typeof plan !== "object") continue;
    const record = plan as Record<string, unknown>;
    const name = typeof record.treatment_plan === "string" ? record.treatment_plan.trim() : "";
    if (!name) continue;
    const teeth = [record.urt, record.ult, record.llt, record.lrt]
      .filter((t): t is string => typeof t === "string" && t.trim() !== "")
      .join(",");
    items.push({
      label: teeth ? `${name} (${teeth})` : name,
      status: effectiveStatus(record as { status?: TreatmentStatus; visitNumber?: number }),
    });
  }
  return items;
}

export default async function TreatmentPlanStatusPage(props: { searchParams: Promise<ReportSearch & { status?: string }> }) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  await auditView(session.user as any, "view /dashboard/reports/treatment-status");

  const sp = await props.searchParams;
  const filters = parseReportFilters(sp);
  const chamberId = filters.chamberId ?? (await getActiveChamberId());
  const statusFilter = (Object.keys(TREATMENT_STATUS_LABEL) as TreatmentStatus[]).find((s) => s === sp.status);

  const appointments = await prisma.appointment.findMany({
    where: {
      datetime: filters.dates,
      prescription: { isNot: null },
      patient: patientScope(session.user as any),
      ...(chamberId && { chamberId }),
      ...(filters.doctorId && { doctorId: filters.doctorId }),
    },
    select: {
      id: true,
      appointmentNo: true,
      datetime: true,
      patient: { select: { id: true, patientNo: true, name: true } },
      doctor: { select: { firstName: true, lastName: true } },
      prescription: { select: { treatmentPlans: true } },
    },
    orderBy: { datetime: "desc" },
  });

  const rows = appointments
    .map((a) => ({ ...a, items: treatments(a.prescription?.treatmentPlans) }))
    .map((a) => ({ ...a, items: statusFilter ? a.items.filter((i) => i.status === statusFilter) : a.items }))
    .filter((a) => a.items.length > 0);

  const counts = (Object.keys(TREATMENT_STATUS_LABEL) as TreatmentStatus[]).map((s) => ({
    status: s,
    count: rows.reduce((n, r) => n + r.items.filter((i) => i.status === s).length, 0),
  }));
  const linkFor = (status?: string) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (v && k !== "status") q.set(k, String(v));
    if (status) q.set("status", status);
    return `/dashboard/reports/treatment-status?${q.toString()}`;
  };

  return (
    <div className="space-y-5">
      <div className="page-header flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="page-title">Treatment Plan Status</h1>
          <p className="page-subtitle">
            Visits {filters.label} • {rows.length} visits with treatment
          </p>
        </div>
        <ReportExport
          filename="treatment-status"
          rows={rows.flatMap((r) =>
            r.items.map((i) => ({
              appointment: `APPN-${r.appointmentNo}`,
              date: formatDateTime(r.datetime),
              pidn: `PIDN-${r.patient.patientNo}`,
              patient: r.patient.name,
              doctor: `${r.doctor.firstName} ${r.doctor.lastName}`.trim(),
              treatment: i.label,
              status: TREATMENT_STATUS_LABEL[i.status],
            }))
          )}
          columns={[
            { key: "appointment", label: "Appointment" },
            { key: "date", label: "Date" },
            { key: "pidn", label: "Patient ID" },
            { key: "patient", label: "Patient" },
            { key: "doctor", label: "Doctor" },
            { key: "treatment", label: "Treatment" },
            { key: "status", label: "Status" },
          ]}
        />
      </div>

      <ReportFilterBar path="/dashboard/reports/treatment-status" filters={{ ...filters, chamberId }} />

      <div className="no-print flex flex-wrap gap-2">
        <Link href={linkFor()} className={`badge ${!statusFilter ? "badge-info" : "badge-neutral"}`}>
          All
        </Link>
        {counts.map((c) => (
          <Link key={c.status} href={linkFor(c.status)} className={`badge ${statusFilter === c.status ? STATUS_BADGE[c.status] : "badge-neutral"}`}>
            {TREATMENT_STATUS_LABEL[c.status]} {statusFilter && statusFilter !== c.status ? "" : `(${c.count})`}
          </Link>
        ))}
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
                <th>Treatments and status</th>
              </tr>
            </thead>
            <PagedBody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">No treatments for this filter</td>
                </tr>
              ) : (
                rows.map((apt) => (
                  <tr key={apt.id}>
                    <td className="font-medium">
                      <Link href={`/dashboard/appointments/${apt.id}`} className="text-primary-600 hover:underline dark:text-primary-400">
                        APPN-{apt.appointmentNo}
                      </Link>
                    </td>
                    <td>
                      {apt.patient.name} <span className="font-mono text-[11px] text-slate-400">PIDN-{apt.patient.patientNo}</span>
                    </td>
                    <td>
                      {apt.doctor.firstName} {apt.doctor.lastName}
                    </td>
                    <td className="whitespace-nowrap">{formatDateTime(apt.datetime)}</td>
                    <td>
                      <div className="flex flex-wrap gap-1">
                        {apt.items.map((tp, i) => (
                          <span key={i} className={`badge ${STATUS_BADGE[tp.status]} text-xs`}>
                            {tp.label}: {TREATMENT_STATUS_LABEL[tp.status]}
                          </span>
                        ))}
                      </div>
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
