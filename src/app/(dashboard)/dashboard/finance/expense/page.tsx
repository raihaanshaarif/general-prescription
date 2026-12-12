import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { getActiveChamberId } from "@/lib/active-chamber";
import { formatCurrency, formatDate } from "@/lib/utils";
import { dateKey } from "@/lib/clinic-time";
import { parseReportFilters, type ReportSearch } from "@/lib/report-filters";
import { EXPENSE_CATEGORIES } from "@/lib/expenses";
import { labExpenses } from "@/lib/lab-accounts";
import Link from "next/link";
import { ReportFilterBar } from "@/components/reports/report-filter-bar";
import { ReportExport } from "@/components/reports/report-export";
import { ExpenseManager, type ExpenseRow } from "./expense-manager";
import { Receipt, Scale, TrendingDown, TrendingUp } from "lucide-react";

const METHOD_LABEL: Record<string, string> = { MobileBanking: "Mobile Banking", Check: "Cheque", Bank: "Bank transfer" };

export default async function ExpensePage(props: { searchParams: Promise<ReportSearch> }) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const me = session.user as any;

  const filters = parseReportFilters(await props.searchParams);
  const chamberId = filters.chamberId ?? (await getActiveChamberId());

  const expenseWhere: Prisma.ExpenseWhereInput = { date: filters.dates, ...(chamberId && { chamberId }) };
  const incomeWhere: Prisma.PaymentTransactionWhereInput = {
    reversedAt: null,
    paymentDate: filters.dates,
    ...(chamberId && { bill: { appointment: { chamberId } } }),
  };

  const [expenses, income, chambers, creators, used, labRowsRaw, labOwed] = await Promise.all([
    prisma.expense.findMany({
      where: expenseWhere,
      include: { chamber: { select: { id: true, name: true } } },
      orderBy: [{ date: "desc" }, { id: "desc" }],
    }),
    prisma.paymentTransaction.aggregate({ where: incomeWhere, _sum: { amount: true } }),
    prisma.chamber.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.user.findMany({ where: { userType: { in: ["admin", "doctor"] } }, select: { id: true, firstName: true, lastName: true } }),
    prisma.expense.findMany({ distinct: ["category"], select: { category: true }, take: 50 }),
    // Money paid to labs counts as expense on the day it is paid
    labExpenses(filters.dates, chamberId ?? null),
    prisma.labCase.aggregate({ where: chamberId ? { chamberId } : {}, _sum: { payable: true, paid: true } }),
  ]);
  const chamberName = new Map(chambers.map((c) => [c.id, c.name]));
  const owedToLabs = Math.max(0, Number(labOwed._sum.payable ?? 0) - Number(labOwed._sum.paid ?? 0));
  const creatorName = new Map(creators.map((u) => [u.id, `${u.firstName} ${u.lastName}`.trim()]));

  const labTotal = labRowsRaw.reduce((s, r) => s + r.amount, 0);
  const totalExpense = expenses.reduce((s, e) => s + Number(e.amount), 0) + labTotal;
  const totalIncome = Number(income._sum.amount ?? 0);
  const net = totalIncome - totalExpense;

  const byCategory = new Map<string, { total: number; count: number }>();
  for (const e of expenses) {
    const g = byCategory.get(e.category) ?? { total: 0, count: 0 };
    g.total += Number(e.amount);
    g.count++;
    byCategory.set(e.category, g);
  }
  if (labRowsRaw.length > 0) byCategory.set("Lab work", { total: labTotal, count: new Set(labRowsRaw.map((r) => r.paymentId)).size });
  const categories = Array.from(byCategory.entries()).sort((a, b) => b[1].total - a[1].total);

  const myId = Number(me.id);
  const rows: ExpenseRow[] = expenses.map((e) => ({
    id: e.id,
    date: dateKey(e.date),
    dateLabel: formatDate(e.date),
    category: e.category,
    description: e.description,
    amount: Number(e.amount),
    paymentMethod: e.paymentMethod,
    methodLabel: METHOD_LABEL[e.paymentMethod] ?? e.paymentMethod,
    paidTo: e.paidTo ?? "",
    reference: e.reference ?? "",
    chamberId: e.chamberId,
    chamberName: e.chamber?.name ?? "",
    createdByName: e.createdBy ? creatorName.get(e.createdBy) ?? "" : "",
    canEdit: me.userType === "admin" || e.createdBy === myId,
  }));
  const labRows: ExpenseRow[] = labRowsRaw.map((r) => ({
    id: -r.paymentId,
    key: `lab-${r.paymentId}-${r.chamberId ?? 0}-${r.advance ? "a" : "c"}`,
    date: dateKey(r.date),
    dateLabel: formatDate(r.date),
    category: "Lab work",
    description: `Payment to ${r.vendorName}${r.advance ? " (paid ahead, not yet for a case)" : ""}`,
    amount: r.amount,
    paymentMethod: r.method,
    methodLabel: METHOD_LABEL[r.method] ?? r.method,
    paidTo: r.vendorName,
    reference: r.reference ?? "",
    chamberId: r.chamberId,
    chamberName: r.chamberId ? chamberName.get(r.chamberId) ?? "" : "",
    createdByName: r.createdBy ? creatorName.get(r.createdBy) ?? "" : "",
    canEdit: false,
    href: `/dashboard/lab-work/labs/${r.vendorId}`,
  }));
  rows.push(...labRows);
  rows.sort((x, y) => (x.date < y.date ? 1 : x.date > y.date ? -1 : 0));

  const csvRows = rows.map((r) => ({
    date: r.dateLabel,
    category: r.category,
    description: r.description,
    paidTo: r.paidTo,
    method: r.methodLabel,
    reference: r.reference,
    chamber: r.chamberName,
    amount: r.amount,
    enteredBy: r.createdByName,
  }));

  // Categories already used in the clinic come first in the form's suggestions
  const suggestions = Array.from(new Set([...used.map((u) => u.category), ...EXPENSE_CATEGORIES]));

  const cards = [
    { label: "Income (collected)", value: totalIncome, icon: TrendingUp, tone: "text-emerald-600 dark:text-emerald-400" },
    { label: "Expenses", value: totalExpense, icon: TrendingDown, tone: "text-red-600 dark:text-red-400" },
    {
      label: net >= 0 ? "Net profit" : "Net loss",
      value: Math.abs(net),
      icon: Scale,
      tone: net >= 0 ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300",
    },
    { label: "Owed to labs", value: owedToLabs, icon: Receipt, tone: owedToLabs > 0 ? "text-amber-700 dark:text-amber-300" : "text-slate-500", href: "/dashboard/lab-work/labs" },
  ];

  return (
    <div className="space-y-5">
      <div className="page-header flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="page-title">Expenses</h1>
          <p className="page-subtitle">
            {filters.label} • {rows.length} expense{rows.length === 1 ? "" : "s"} • {formatCurrency(totalExpense)}
          </p>
        </div>
        <ReportExport
          rows={csvRows}
          filename={`expenses-${filters.from}-${filters.to}`}
          columns={[
            { key: "date", label: "Date" },
            { key: "category", label: "Category" },
            { key: "description", label: "Description" },
            { key: "paidTo", label: "Paid to" },
            { key: "method", label: "Method" },
            { key: "reference", label: "Reference" },
            { key: "chamber", label: "Chamber" },
            { key: "amount", label: "Amount (BDT)" },
            { key: "enteredBy", label: "Entered by" },
          ]}
        />
      </div>

      <ReportFilterBar path="/dashboard/finance/expense" filters={{ ...filters, chamberId }} showDoctor={false} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="stat-card relative">
            {"href" in c && c.href && <Link href={c.href} className="absolute inset-0" aria-label={c.label} />}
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

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card self-start p-0">
          <div className="border-b border-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-800 dark:border-slate-800 dark:text-slate-100">
            By category
          </div>
          <div className="table-container">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Category</th>
                  <th className="text-right">Amount</th>
                  <th className="text-right">Share</th>
                </tr>
              </thead>
              <tbody>
                {categories.length === 0 && (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-slate-400">No expenses in this range</td>
                  </tr>
                )}
                {categories.map(([name, g]) => (
                  <tr key={name}>
                    <td>
                      {name} <span className="text-xs text-slate-400">({g.count})</span>
                    </td>
                    <td className="text-right font-medium">{formatCurrency(g.total)}</td>
                    <td className="text-right text-slate-500">{totalExpense ? Math.round((g.total / totalExpense) * 100) : 0}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-2">
          <ExpenseManager rows={rows} chambers={chambers} defaultChamberId={chamberId ?? null} categories={suggestions} today={dateKey()} />
        </div>
      </div>
    </div>
  );
}
