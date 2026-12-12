import { PagedBody } from "@/components/pagination";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { auditView } from "@/lib/access";
import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { getActiveChamberId } from "@/lib/active-chamber";
import Link from "next/link";
import { formatCurrency, formatDate } from "@/lib/utils";
import { parseReportFilters, type ReportSearch } from "@/lib/report-filters";
import { ReportFilterBar } from "@/components/reports/report-filter-bar";
import { ReportExport } from "@/components/reports/report-export";

const DAY = 86_400_000;

export default async function PatientDueReportPage(props: { searchParams: Promise<ReportSearch> }) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  await auditView(session.user as any, "view /dashboard/reports/patient-due");

  // What is owed now; the date range narrows it to bills made in that period
  const filters = parseReportFilters(await props.searchParams, "all");
  const chamberId = filters.chamberId ?? (await getActiveChamberId());

  const bills = await prisma.bill.findMany({
    where: {
      billStatus: { in: ["open", "partial"] },
      dueAmount: { gt: 0 },
      ...(!filters.allTime && { createdAt: filters.dates }),
      ...((chamberId || filters.doctorId) && {
        appointment: { ...(chamberId && { chamberId }), ...(filters.doctorId && { doctorId: filters.doctorId }) },
      }),
    } satisfies Prisma.BillWhereInput,
    select: { patientId: true, dueAmount: true, createdAt: true, patient: { select: { patientNo: true, name: true, phone: true } } },
  });

  const byPatient = new Map<number, { id: number; patientNo: number; name: string; phone: string; due: number; bills: number; oldest: Date }>();
  for (const b of bills) {
    const row = byPatient.get(b.patientId) ?? { id: b.patientId, patientNo: b.patient.patientNo, name: b.patient.name, phone: b.patient.phone || "", due: 0, bills: 0, oldest: b.createdAt };
    row.due += Number(b.dueAmount);
    row.bills++;
    if (b.createdAt < row.oldest) row.oldest = b.createdAt;
    byPatient.set(b.patientId, row);
  }
  const now = Date.now();
  const dueList = Array.from(byPatient.values())
    .map((r) => ({ ...r, days: Math.floor((now - r.oldest.getTime()) / DAY) }))
    .sort((a, b) => b.due - a.due);
  const totalDue = dueList.reduce((s, d) => s + d.due, 0);
  const aging = [
    { label: "Under 30 days", test: (d: number) => d < 30 },
    { label: "30 to 90 days", test: (d: number) => d >= 30 && d < 90 },
    { label: "Over 90 days", test: (d: number) => d >= 90 },
  ].map((a) => ({ label: a.label, total: dueList.filter((d) => a.test(d.days)).reduce((s, d) => s + d.due, 0) }));

  return (
    <div className="space-y-5">
      <div className="page-header flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="page-title">Patient Due Report</h1>
          <p className="page-subtitle">
            {filters.allTime ? "All open bills" : `Bills made ${filters.label}`} • {dueList.length} patients • {formatCurrency(totalDue)} outstanding
          </p>
        </div>
        <ReportExport
          filename="patient-dues"
          rows={dueList.map((d) => ({ pidn: `PIDN-${d.patientNo}`, name: d.name, phone: d.phone, bills: d.bills, oldest: formatDate(d.oldest), days: d.days, due: d.due }))}
          columns={[
            { key: "pidn", label: "Patient ID" },
            { key: "name", label: "Patient" },
            { key: "phone", label: "Phone" },
            { key: "bills", label: "Open bills" },
            { key: "oldest", label: "Oldest bill" },
            { key: "days", label: "Days outstanding" },
            { key: "due", label: "Due (BDT)" },
          ]}
        />
      </div>

      <ReportFilterBar path="/dashboard/reports/patient-due" filters={{ ...filters, chamberId }} allowAllTime />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="stat-card">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Total outstanding</p>
          <p className="text-xl font-bold text-red-600 dark:text-red-400">{formatCurrency(totalDue)}</p>
        </div>
        {aging.map((a) => (
          <div key={a.label} className="stat-card">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{a.label}</p>
            <p className="text-xl font-bold text-slate-900 dark:text-slate-100">{formatCurrency(a.total)}</p>
          </div>
        ))}
      </div>

      <div className="card p-0">
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Patient</th>
                <th>Phone</th>
                <th className="text-right">Open bills</th>
                <th>Oldest bill</th>
                <th className="text-right">Due</th>
              </tr>
            </thead>
            <PagedBody>
              {dueList.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">No outstanding dues</td>
                </tr>
              ) : (
                dueList.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <Link href={`/dashboard/patients/${d.id}/ledger`} className="font-medium text-primary-600 hover:underline dark:text-primary-400">
                        {d.name}
                      </Link>{" "}
                      <span className="font-mono text-[11px] text-slate-400">PIDN-{d.patientNo}</span>
                    </td>
                    <td>{d.phone}</td>
                    <td className="text-right">{d.bills}</td>
                    <td className="whitespace-nowrap">
                      {formatDate(d.oldest)} <span className={`text-xs ${d.days >= 90 ? "text-red-600" : "text-slate-400"}`}>({d.days} days)</span>
                    </td>
                    <td className="text-right font-bold text-red-600 dark:text-red-300">{formatCurrency(d.due)}</td>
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
