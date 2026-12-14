import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Prisma } from "@prisma/client";
import { getActiveChamberId } from "@/lib/active-chamber";
import { formatCurrency, formatDate } from "@/lib/utils";
import { parseReportFilters, type ReportSearch } from "@/lib/report-filters";
import { ReportFilterBar } from "@/components/reports/report-filter-bar";
import { ReportExport } from "@/components/reports/report-export";
import { PagedBody } from "@/components/pagination";
import { Banknote, CreditCard, Smartphone, TrendingUp } from "lucide-react";

const METHOD_LABEL: Record<string, string> = { MobileBanking: "Mobile Banking", Check: "Cheque", Online: "Online" };

export default async function IncomePage(props: { searchParams: Promise<ReportSearch> }) {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const filters = parseReportFilters(await props.searchParams);
  // A chamber picked in the filter wins; otherwise the chamber the user is working in
  const chamberId = filters.chamberId ?? (await getActiveChamberId());

  const where: Prisma.PaymentTransactionWhereInput = {
    reversedAt: null,
    paymentDate: filters.dates,
    ...((chamberId || filters.doctorId) && {
      bill: {
        appointment: {
          ...(chamberId && { chamberId }),
          ...(filters.doctorId && { doctorId: filters.doctorId }),
        },
      },
    }),
  };

  const [transactions, reversedCount] = await Promise.all([
    prisma.paymentTransaction.findMany({
      where,
      include: {
        bill: {
          select: {
            billNumber: true,
            treatmentType: true,
            patient: { select: { id: true, patientNo: true, name: true } },
            appointment: {
              select: {
                chamber: { select: { id: true, name: true } },
                doctor: { select: { id: true, firstName: true, lastName: true } },
              },
            },
          },
        },
      },
      orderBy: { paymentDate: "desc" },
    }),
    prisma.paymentTransaction.count({ where: { ...where, reversedAt: { not: null } } }),
  ]);

  const sum = (rows: typeof transactions) => rows.reduce((s, t) => s + Number(t.amount), 0);
  const totalIncome = sum(transactions);
  const byMethod = (m: string) => sum(transactions.filter((t) => t.paymentMethod === m));
  const totalCash = byMethod("Cash");
  const totalCard = byMethod("Card");
  const totalMobile = byMethod("MobileBanking");
  const totalOther = totalIncome - totalCash - totalCard - totalMobile;

  const group = (key: (t: (typeof transactions)[number]) => string) => {
    const m = new Map<string, { total: number; count: number }>();
    for (const t of transactions) {
      const k = key(t);
      const g = m.get(k) ?? { total: 0, count: 0 };
      g.total += Number(t.amount);
      g.count++;
      m.set(k, g);
    }
    return Array.from(m.entries()).sort((a, b) => b[1].total - a[1].total);
  };
  const doctorName = (t: (typeof transactions)[number]) => {
    const d = t.bill.appointment?.doctor;
    return d ? `${d.firstName} ${d.lastName}`.trim() : "No appointment";
  };
  const chamberName = (t: (typeof transactions)[number]) => t.bill.appointment?.chamber?.name ?? "No chamber";
  const byDoctor = group(doctorName);
  const byChamber = group(chamberName);

  const csvRows = transactions.map((t) => ({
    date: formatDate(t.paymentDate),
    receipt: t.receiptNumber,
    patient: t.bill.patient.name,
    pidn: `PIDN-${t.bill.patient.patientNo}`,
    doctor: doctorName(t),
    chamber: chamberName(t),
    bill: t.bill.billNumber,
    method: METHOD_LABEL[t.paymentMethod] ?? t.paymentMethod,
    amount: Number(t.amount),
    note: t.note ?? "",
  }));

  const cards = [
    { label: "Total income", value: totalIncome, icon: TrendingUp, tone: "text-emerald-600 dark:text-emerald-400" },
    { label: "Cash", value: totalCash, icon: Banknote, tone: "text-slate-900 dark:text-slate-100" },
    { label: "Card / POS", value: totalCard, icon: CreditCard, tone: "text-slate-900 dark:text-slate-100" },
    { label: "Mobile banking", value: totalMobile, icon: Smartphone, tone: "text-slate-900 dark:text-slate-100" },
  ];

  return (
    <div className="space-y-5">
      <div className="page-header flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="page-title">Income Report</h1>
          <p className="page-subtitle">
            {filters.label} • {transactions.length} payment{transactions.length === 1 ? "" : "s"} • {formatCurrency(totalIncome)}
            {reversedCount > 0 && ` • ${reversedCount} reversed payment${reversedCount === 1 ? "" : "s"} left out`}
          </p>
        </div>
        <ReportExport
          rows={csvRows}
          filename={`income-${filters.from || "all"}-${filters.to || ""}`}
          columns={[
            { key: "date", label: "Date" },
            { key: "receipt", label: "Receipt" },
            { key: "patient", label: "Patient" },
            { key: "pidn", label: "Patient ID" },
            { key: "doctor", label: "Doctor" },
            { key: "chamber", label: "Chamber" },
            { key: "bill", label: "Bill" },
            { key: "method", label: "Method" },
            { key: "amount", label: "Amount (BDT)" },
            { key: "note", label: "Note" },
          ]}
        />
      </div>

      <ReportFilterBar path="/dashboard/finance/income" filters={{ ...filters, chamberId }} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="stat-card">
            <div className="flex items-center gap-3">
              <c.icon size={18} className="text-slate-400" />
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">{c.label}</p>
                <p className={`text-xl font-bold ${c.tone}`}>{formatCurrency(c.value)}</p>
              </div>
            </div>
          </div>
        ))}
      </div>
      {totalOther > 0.005 && (
        <p className="text-xs text-slate-500">Cheque and online transfers: {formatCurrency(totalOther)}</p>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {[
          { title: "By doctor", rows: byDoctor },
          { title: "By chamber", rows: byChamber },
        ].map((block) => (
          <div key={block.title} className="card p-0">
            <div className="border-b border-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-800 dark:border-slate-800 dark:text-slate-100">
              {block.title}
            </div>
            <div className="table-container">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{block.title === "By doctor" ? "Doctor" : "Chamber"}</th>
                    <th className="text-right">Payments</th>
                    <th className="text-right">Amount</th>
                    <th className="text-right">Share</th>
                  </tr>
                </thead>
                <tbody>
                  {block.rows.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-slate-400">No payments in this range</td>
                    </tr>
                  )}
                  {block.rows.map(([name, g]) => (
                    <tr key={name}>
                      <td>{name}</td>
                      <td className="text-right">{g.count}</td>
                      <td className="text-right font-medium">{formatCurrency(g.total)}</td>
                      <td className="text-right text-slate-500">{totalIncome ? Math.round((g.total / totalIncome) * 100) : 0}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>

      <div className="card p-0">
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Patient</th>
                <th>Doctor</th>
                <th>Bill</th>
                <th>Method</th>
                <th className="text-right">Amount</th>
                <th className="no-print">Receipt</th>
              </tr>
            </thead>
            <PagedBody>
              {transactions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">No payments in this range</td>
                </tr>
              ) : (
                transactions.map((t) => (
                  <tr key={t.id}>
                    <td className="whitespace-nowrap">{formatDate(t.paymentDate)}</td>
                    <td>
                      {t.bill.patient.name}{" "}
                      <span className="font-mono text-[11px] font-medium tabular-nums text-slate-600 dark:text-slate-400">PIDN-{t.bill.patient.patientNo}</span>
                    </td>
                    <td className="text-slate-600 dark:text-slate-300">{doctorName(t)}</td>
                    <td className="font-mono text-xs">{t.bill.billNumber}</td>
                    <td>
                      <span className="badge badge-neutral">{METHOD_LABEL[t.paymentMethod] ?? t.paymentMethod}</span>
                    </td>
                    <td className="text-right font-medium text-emerald-600 dark:text-emerald-300">{formatCurrency(Number(t.amount))}</td>
                    <td className="no-print">
                      <Link href={`/dashboard/billing/receipt/${t.id}`} className="text-xs text-primary-700 hover:underline dark:text-primary-300">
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
