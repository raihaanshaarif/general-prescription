import { PagedBody } from "@/components/pagination";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { patientScope, auditView } from "@/lib/access";
import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { getActiveChamberId } from "@/lib/active-chamber";
import Link from "next/link";
import { formatCurrency } from "@/lib/utils";
import { parseReportFilters, type ReportSearch } from "@/lib/report-filters";
import { ReportFilterBar } from "@/components/reports/report-filter-bar";
import { ReportExport } from "@/components/reports/report-export";

export default async function PatientLedgersPage(props: { searchParams: Promise<ReportSearch> }) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  await auditView(session.user as any, "view /dashboard/reports/patient-ledgers");

  const filters = parseReportFilters(await props.searchParams, "all");
  const chamberId = filters.chamberId ?? (await getActiveChamberId());

  // Bills made in the chosen range, by the chosen doctor and chamber
  const billWhere: Prisma.BillWhereInput = {
    ...(!filters.allTime && { createdAt: filters.dates }),
    ...((chamberId || filters.doctorId) && {
      appointment: { ...(chamberId && { chamberId }), ...(filters.doctorId && { doctorId: filters.doctorId }) },
    }),
  };

  const patients = await prisma.patient.findMany({
    where: { AND: [patientScope(session.user as any), { bills: { some: billWhere } }] },
    select: {
      id: true,
      patientNo: true,
      name: true,
      phone: true,
      bills: { where: billWhere, select: { subtotal: true, netAmount: true, paidAmount: true, dueAmount: true, appointmentId: true } },
    },
    orderBy: { name: "asc" },
  });

  const ledgers = patients.map((p) => {
    const sum = (k: "subtotal" | "netAmount" | "paidAmount" | "dueAmount") => p.bills.reduce((s, b) => s + Number(b[k]), 0);
    const billed = sum("subtotal");
    const net = sum("netAmount");
    return {
      id: p.id,
      patientNo: p.patientNo,
      name: p.name,
      phone: p.phone || "",
      visits: new Set(p.bills.map((b) => b.appointmentId).filter(Boolean)).size,
      billed,
      discount: billed - net,
      net,
      paid: sum("paidAmount"),
      // What the bills still say is due: already after payments, discounts and approved adjustments
      due: sum("dueAmount"),
    };
  });
  const total = (k: "billed" | "discount" | "net" | "paid" | "due") => ledgers.reduce((s, l) => s + l[k], 0);

  return (
    <div className="space-y-5">
      <div className="page-header flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="page-title">Patient Ledgers</h1>
          <p className="page-subtitle">
            Bills made: {filters.label} • {ledgers.length} patients • billed {formatCurrency(total("net"))}, due {formatCurrency(total("due"))}
          </p>
        </div>
        <ReportExport
          filename="patient-ledgers"
          rows={ledgers.map((l) => ({ ...l, pidn: `PIDN-${l.patientNo}` }))}
          columns={[
            { key: "pidn", label: "Patient ID" },
            { key: "name", label: "Patient" },
            { key: "phone", label: "Phone" },
            { key: "visits", label: "Visits billed" },
            { key: "billed", label: "Billed" },
            { key: "discount", label: "Discount" },
            { key: "net", label: "Net" },
            { key: "paid", label: "Paid" },
            { key: "due", label: "Due" },
          ]}
        />
      </div>

      <ReportFilterBar path="/dashboard/reports/patient-ledgers" filters={{ ...filters, chamberId }} allowAllTime />

      <div className="card p-0">
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Patient</th>
                <th>Phone</th>
                <th className="text-right">Visits</th>
                <th className="text-right">Billed</th>
                <th className="text-right">Discount</th>
                <th className="text-right">Paid</th>
                <th className="text-right">Due</th>
              </tr>
            </thead>
            <PagedBody>
              {ledgers.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">No bills for this filter</td>
                </tr>
              )}
              {ledgers.map((l) => (
                <tr key={l.id}>
                  <td>
                    <Link href={`/dashboard/patients/${l.id}/ledger`} className="font-medium text-primary-600 hover:underline dark:text-primary-400">
                      {l.name}
                    </Link>{" "}
                    <span className="font-mono text-[11px] text-slate-400">PIDN-{l.patientNo}</span>
                  </td>
                  <td>{l.phone}</td>
                  <td className="text-right">{l.visits}</td>
                  <td className="text-right">{formatCurrency(l.billed)}</td>
                  <td className="text-right">{formatCurrency(l.discount)}</td>
                  <td className="text-right text-emerald-600 dark:text-emerald-300">{formatCurrency(l.paid)}</td>
                  <td className={`text-right ${l.due > 0 ? "font-bold text-red-600 dark:text-red-300" : "text-emerald-600 dark:text-emerald-300"}`}>
                    {formatCurrency(l.due)}
                  </td>
                </tr>
              ))}
            </PagedBody>
            {ledgers.length > 0 && (
              <tfoot>
                <tr className="font-semibold">
                  <td colSpan={3}>Total</td>
                  <td className="text-right">{formatCurrency(total("billed"))}</td>
                  <td className="text-right">{formatCurrency(total("discount"))}</td>
                  <td className="text-right">{formatCurrency(total("paid"))}</td>
                  <td className="text-right">{formatCurrency(total("due"))}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
}
