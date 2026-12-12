import Link from "next/link";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getActiveChamberId } from "@/lib/active-chamber";
import { formatCurrency, formatDate } from "@/lib/utils";
import { parseReportFilters, type ReportSearch } from "@/lib/report-filters";
import { parseSearch } from "@/lib/search";
import { ReportFilterBar } from "@/components/reports/report-filter-bar";
import { ReportExport } from "@/components/reports/report-export";
import { PagedBody } from "@/components/pagination";

export type BillListSearch = ReportSearch & { q?: string; status?: string };

const STATUSES = [
  { value: "", label: "Any status" },
  { value: "unpaid", label: "Unpaid (open or partly paid)" },
  { value: "open", label: "Open" },
  { value: "partial", label: "Partly paid" },
  { value: "settled", label: "Paid" },
  { value: "written-off", label: "Written off" },
  { value: "abandoned", label: "Abandoned" },
];
const STATUS_BADGE: Record<string, string> = {
  open: "badge badge-warning",
  partial: "badge badge-warning",
  settled: "badge badge-completed",
  "written-off": "badge badge-neutral",
  abandoned: "badge badge-neutral",
};
const STATUS_LABEL: Record<string, string> = { partial: "Partly paid", settled: "Paid" };

/**
 * One list for investigation bills and treatment plan bills: search by patient
 * name, phone, PIDN or bill number, date range, doctor, chamber and status, with
 * totals, export and print.
 */
export async function BillList({
  kind,
  path,
  title,
  searchParams,
}: {
  kind: "investigation" | "treatment";
  path: string;
  title: string;
  searchParams: BillListSearch;
}) {
  const filters = parseReportFilters(searchParams, "all");
  const chamberId = filters.chamberId ?? (await getActiveChamberId());
  const q = (searchParams.q ?? "").trim();
  const status = searchParams.status ?? "";
  const ids = parseSearch(q);

  const where: Prisma.BillWhereInput = {
    treatmentType: kind === "investigation" ? "investigation" : { not: "investigation" },
    createdAt: filters.dates,
    ...(status === "unpaid" ? { billStatus: { in: ["open", "partial"] } } : status ? { billStatus: status } : {}),
    ...((chamberId || filters.doctorId) && {
      appointment: { ...(chamberId && { chamberId }), ...(filters.doctorId && { doctorId: filters.doctorId }) },
    }),
    ...(q && {
      OR: [
        ...(ids.id !== null && ids.kind !== "appointment" ? [{ patient: { patientNo: ids.id } }] : []),
        ...(ids.id !== null && ids.kind !== "patient" ? [{ appointment: { appointmentNo: ids.id } }] : []),
        { billNumber: { contains: q, mode: "insensitive" as const } },
        { patient: { name: { contains: q, mode: "insensitive" as const } } },
        { patient: { phone: { contains: q } } },
        { treatmentDescription: { contains: q, mode: "insensitive" as const } },
      ],
    }),
  };

  const bills = await prisma.bill.findMany({
    where,
    include: {
      patient: { select: { id: true, patientNo: true, name: true, phone: true } },
      appointment: { select: { id: true, appointmentNo: true, doctor: { select: { firstName: true, lastName: true } } } },
    },
    orderBy: { createdAt: "desc" },
    take: 2000,
  });

  const sum = (k: "netAmount" | "paidAmount" | "dueAmount" | "subtotal") => bills.reduce((s, b) => s + Number(b[k]), 0);
  const totals = { billed: sum("netAmount"), paid: sum("paidAmount"), due: sum("dueAmount") };
  const discount = (b: (typeof bills)[number]) => Number(b.subtotal) - Number(b.netAmount);
  const doctor = (b: (typeof bills)[number]) => (b.appointment ? `${b.appointment.doctor.firstName} ${b.appointment.doctor.lastName}`.trim() : "");

  const csvRows = bills.map((b) => ({
    date: formatDate(b.createdAt),
    bill: b.billNumber,
    patient: b.patient.name,
    pidn: `PIDN-${b.patient.patientNo}`,
    phone: b.patient.phone ?? "",
    doctor: doctor(b),
    for: b.treatmentDescription,
    total: Number(b.subtotal),
    discount: discount(b),
    net: Number(b.netAmount),
    paid: Number(b.paidAmount),
    due: Number(b.dueAmount),
    status: STATUS_LABEL[b.billStatus] ?? b.billStatus,
  }));

  const keep = new URLSearchParams();
  if (!filters.allTime) {
    keep.set("from", filters.from);
    keep.set("to", filters.to);
  }
  if (filters.doctorId) keep.set("doctor", String(filters.doctorId));
  if (filters.chamberId) keep.set("chamber", String(filters.chamberId));

  return (
    <div className="space-y-4">
      <div className="page-header flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="page-title">{title}</h1>
          <p className="page-subtitle">
            {filters.label} • {bills.length} bill{bills.length === 1 ? "" : "s"}
            {bills.length === 2000 && " (first 2,000; narrow the dates to see the rest)"}
          </p>
        </div>
        <ReportExport
          rows={csvRows}
          filename={`${kind}-bills-${filters.from || "all"}-${filters.to || ""}`}
          columns={[
            { key: "date", label: "Date" },
            { key: "bill", label: "Bill" },
            { key: "patient", label: "Patient" },
            { key: "pidn", label: "Patient ID" },
            { key: "phone", label: "Phone" },
            { key: "doctor", label: "Doctor" },
            { key: "for", label: "For" },
            { key: "total", label: "Total (BDT)" },
            { key: "discount", label: "Discount (BDT)" },
            { key: "net", label: "Net (BDT)" },
            { key: "paid", label: "Paid (BDT)" },
            { key: "due", label: "Due (BDT)" },
            { key: "status", label: "Status" },
          ]}
        />
      </div>

      <form method="get" action={path} className="no-print card flex flex-wrap items-end gap-3">
        {[...keep.entries()].map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        <div className="min-w-[16rem] flex-1">
          <label className="form-label" htmlFor="bl-q">Search</label>
          <input id="bl-q" name="q" defaultValue={q} className="form-input" placeholder="Patient name, phone, PIDN-12 or bill number" />
        </div>
        <div>
          <label className="form-label" htmlFor="bl-status">Status</label>
          <select id="bl-status" name="status" defaultValue={status} className="form-input">
            {STATUSES.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
        </div>
        <button type="submit" className="btn-primary">Search</button>
        {(q || status) && (
          <Link href={`${path}?${keep.toString()}`} className="btn-ghost">Clear</Link>
        )}
      </form>

      <ReportFilterBar path={path} filters={{ ...filters, chamberId }} allowAllTime keepParams={{ q, status }} />

      <div className="grid grid-cols-3 gap-3">
        {[
          { label: "Billed", value: totals.billed, tone: "text-slate-900 dark:text-slate-100" },
          { label: "Paid", value: totals.paid, tone: "text-emerald-700 dark:text-emerald-300" },
          { label: "Due", value: totals.due, tone: "text-red-600 dark:text-red-300" },
        ].map((c) => (
          <div key={c.label} className="stat-card">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">{c.label}</p>
            <p className={`text-xl font-bold ${c.tone}`}>{formatCurrency(c.value)}</p>
          </div>
        ))}
      </div>

      <div className="card p-0">
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Bill</th>
                <th>Patient</th>
                <th>{kind === "investigation" ? "Tests" : "Treatment"}</th>
                <th className="text-right">Net</th>
                <th className="text-right">Paid</th>
                <th className="text-right">Due</th>
                <th>Status</th>
              </tr>
            </thead>
            <PagedBody>
              {bills.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">No bills match</td>
                </tr>
              ) : (
                bills.map((b) => (
                  <tr key={b.id}>
                    <td className="whitespace-nowrap">{formatDate(b.createdAt)}</td>
                    <td>
                      <div className="font-mono text-xs text-slate-700 dark:text-slate-200">{b.billNumber}</div>
                      {b.appointmentId && (
                        <Link href={`/dashboard/appointments/${b.appointmentId}`} className="text-[11px] text-primary-700 hover:underline dark:text-primary-300">
                          APPN-{b.appointment?.appointmentNo}
                        </Link>
                      )}
                    </td>
                    <td>
                      <Link href={`/dashboard/patients/${b.patient.id}`} className="font-medium text-slate-900 hover:underline dark:text-slate-100">
                        {b.patient.name}
                      </Link>{" "}
                      <span className="font-mono text-[11px] text-primary-700 dark:text-primary-400">PIDN-{b.patient.patientNo}</span>
                      {doctor(b) && <div className="text-[11px] text-slate-400">{doctor(b)}</div>}
                    </td>
                    <td className="max-w-[18rem] truncate text-slate-600 dark:text-slate-300" title={b.treatmentDescription}>
                      {b.treatmentDescription}
                    </td>
                    <td className="whitespace-nowrap text-right">
                      {formatCurrency(Number(b.netAmount))}
                      {discount(b) > 0 && <div className="text-[11px] text-slate-400">less {formatCurrency(discount(b))}</div>}
                    </td>
                    <td className="whitespace-nowrap text-right text-emerald-700 dark:text-emerald-300">{formatCurrency(Number(b.paidAmount))}</td>
                    <td className={`whitespace-nowrap text-right ${Number(b.dueAmount) > 0 ? "font-medium text-red-600 dark:text-red-300" : "text-slate-400"}`}>
                      {formatCurrency(Number(b.dueAmount))}
                    </td>
                    <td>
                      <span className={`${STATUS_BADGE[b.billStatus] ?? "badge badge-neutral"} whitespace-nowrap`}>
                        {STATUS_LABEL[b.billStatus] ?? b.billStatus}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </PagedBody>
            {bills.length > 0 && (
              <tfoot>
                <tr className="font-semibold">
                  <td colSpan={4}>Total</td>
                  <td className="text-right">{formatCurrency(totals.billed)}</td>
                  <td className="text-right text-emerald-700 dark:text-emerald-300">{formatCurrency(totals.paid)}</td>
                  <td className="text-right text-red-600 dark:text-red-300">{formatCurrency(totals.due)}</td>
                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
}
