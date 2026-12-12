import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { auditView, isAdmin, isClinicManager } from "@/lib/access";
import { getActiveChamberId } from "@/lib/active-chamber";
import { dateKey } from "@/lib/clinic-time";
import { LAB_STATUS, type LabStatus } from "@/lib/lab-cases";
import { METHOD_LABEL, vendorTotals } from "@/lib/lab-accounts";
import { labPerformance } from "@/lib/lab-stats";
import { formatCurrency, formatDate } from "@/lib/utils";
import { PagedBody } from "@/components/pagination";
import { PaymentBadge } from "@/components/lab/lab-case-row";
import { LabPaymentForm, ReversePaymentButton } from "@/components/lab/lab-payment-form";
import { LabPriceList, LabVendorForm } from "@/components/lab/lab-vendor-forms";

const DAY = 86400_000;

/** One lab's account: its cases with what each owes, its payments, and paying it. */
export default async function LabAccountPage(props: { params: Promise<{ id: string }>; searchParams: Promise<{ show?: string }> }) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const user = session.user as any;
  if (!isClinicManager(user)) redirect("/dashboard/lab-work");
  const id = Number((await props.params).id);
  const vendor = Number.isInteger(id)
    ? await prisma.labVendor.findUnique({ where: { id }, include: { prices: { orderBy: { work: "asc" } } } })
    : null;
  if (!vendor) notFound();
  await auditView(user, `view lab ${vendor.name}`);

  const [totalsMap, perfMap, cases, payments, chambers, activeChamber] = await Promise.all([
    vendorTotals([vendor.id]),
    labPerformance([vendor.id]),
    prisma.labCase.findMany({
      where: { vendorId: vendor.id },
      orderBy: [{ sentDate: "desc" }, { id: "desc" }],
      include: { patient: { select: { name: true, patientNo: true } } },
    }),
    prisma.labPayment.findMany({
      where: { vendorId: vendor.id },
      orderBy: [{ date: "desc" }, { id: "desc" }],
      include: { allocations: { select: { amount: true, labCase: { select: { id: true, caseNo: true } } } }, chamber: { select: { name: true } } },
    }),
    prisma.chamber.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    getActiveChamberId(),
  ]);
  const t = totalsMap.get(vendor.id) ?? { billed: 0, paid: 0, due: 0, credit: 0, cases: 0 };
  const perf = perfMap.get(vendor.id);
  const people = await prisma.user.findMany({
    where: { id: { in: Array.from(new Set(payments.flatMap((p) => [p.createdBy, p.reversedBy]).filter((x): x is number => !!x))) } },
    select: { id: true, firstName: true, lastName: true },
  });
  const who = new Map(people.map((p) => [p.id, `${p.firstName} ${p.lastName}`.trim()]));

  const dueOf = (c: { payable: unknown; paid: unknown }) => Math.max(0, Math.round((Number(c.payable) - Number(c.paid)) * 100) / 100);
  const unpaid = cases.filter((c) => dueOf(c) > 0).sort((a, b) => a.sentDate.getTime() - b.sentDate.getTime() || a.id - b.id);
  const show = (await props.searchParams).show === "all" || unpaid.length === 0 ? "all" : "unpaid";
  const listed = show === "all" ? cases : [...unpaid].reverse();

  // How long the money has been owed, by the day the work was sent
  const now = Date.now();
  const aging = [
    { label: "Up to 30 days", min: 0, max: 30, total: 0 },
    { label: "31 to 60 days", min: 31, max: 60, total: 0 },
    { label: "61 to 90 days", min: 61, max: 90, total: 0 },
    { label: "Over 90 days", min: 91, max: Infinity, total: 0 },
  ];
  for (const c of unpaid) {
    // A case sent today can carry a time a few hours ahead of now (dates are saved at the
    // clinic's midday), which made its age -1 and matched no row: it counts as 0 days.
    const age = Math.max(0, Math.floor((now - c.sentDate.getTime()) / DAY));
    (aging.find((a) => age >= a.min && age <= a.max) ?? aging[0]).total += dueOf(c);
  }

  const stat = (label: string, value: string, tone = "text-slate-900 dark:text-slate-100", sub?: string) => (
    <div className="stat-card">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">{label}</p>
      <p className={`text-xl font-bold ${tone}`}>{value}</p>
      {sub && <p className="text-[11px] text-slate-400">{sub}</p>}
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="page-header">
        <Link href="/dashboard/lab-work/labs" className="mb-1 inline-flex items-center gap-1 text-[12px] text-slate-500 hover:underline">
          <ArrowLeft size={12} /> Labs and payments
        </Link>
        <h1 className="page-title">
          {vendor.name}
          {!vendor.isActive && <span className="badge badge-neutral ml-2 align-middle">Not in use</span>}
        </h1>
        <p className="page-subtitle">{[vendor.contactPerson, vendor.phone, vendor.address].filter(Boolean).join(" · ") || "No contact details yet"}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stat("Billed", formatCurrency(t.billed), undefined, `${t.cases} case${t.cases === 1 ? "" : "s"}`)}
        {stat("Paid", formatCurrency(t.paid))}
        {stat("Owed", formatCurrency(Math.max(0, t.due)), t.due > 0 ? "text-red-600 dark:text-red-300" : "text-slate-500", unpaid.length ? `${unpaid.length} unpaid case${unpaid.length === 1 ? "" : "s"}` : undefined)}
        {stat("Credit", formatCurrency(t.credit), t.credit > 0 ? "text-emerald-700 dark:text-emerald-300" : "text-slate-500", t.credit > 0 ? "Paid ahead: goes to the next work" : undefined)}
      </div>

      <LabPaymentForm
        vendorId={vendor.id}
        vendorName={vendor.name}
        due={Math.max(0, t.due)}
        credit={t.credit}
        cases={unpaid.map((c) => ({
          id: c.id,
          caseNo: c.caseNo,
          label: `${c.patient.name} · ${c.work}${c.teeth ? ` (${c.teeth})` : ""}`,
          sentLabel: formatDate(c.sentDate),
          due: dueOf(c),
        }))}
        chambers={chambers}
        defaultChamberId={activeChamber}
        today={dateKey()}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card space-y-2">
          <h2 className="font-semibold text-slate-900 dark:text-slate-100">How long it has been owed</h2>
          <dl className="grid grid-cols-2 gap-y-1 text-sm">
            {aging.map((a) => (
              <div key={a.label} className="contents">
                <dt className="text-slate-500">{a.label}</dt>
                <dd className={`text-right ${a.total > 0 && a.min > 60 ? "font-medium text-red-600 dark:text-red-300" : ""}`}>{formatCurrency(a.total)}</dd>
              </div>
            ))}
          </dl>
          <h2 className="pt-2 font-semibold text-slate-900 dark:text-slate-100">Last 12 months</h2>
          <dl className="grid grid-cols-2 gap-y-1 text-sm">
            <dt className="text-slate-500">Average turnaround</dt>
            <dd className="text-right">{perf?.avgDays != null ? `${perf.avgDays} days` : "-"}</dd>
            <dt className="text-slate-500">Came back late</dt>
            <dd className="text-right">{perf?.latePct != null ? `${perf.latePct}%` : "-"}</dd>
            <dt className="text-slate-500">Needed a remake</dt>
            <dd className="text-right">{perf?.remakePct != null ? `${perf.remakePct}%` : "-"}</dd>
          </dl>
        </div>
        <div className="card space-y-2">
          <h2 className="font-semibold text-slate-900 dark:text-slate-100">Prices</h2>
          <LabPriceList vendorId={vendor.id} prices={vendor.prices.map((p) => ({ work: p.work, price: Number(p.price) }))} canEdit={isAdmin(user)} />
        </div>
        <details className="card">
          <summary className="cursor-pointer font-semibold text-slate-900 dark:text-slate-100">Lab details</summary>
          <div className="mt-3">
            <LabVendorForm
              initial={{
                id: vendor.id,
                name: vendor.name,
                contactPerson: vendor.contactPerson ?? "",
                phone: vendor.phone ?? "",
                address: vendor.address ?? "",
                notes: vendor.notes ?? "",
                isActive: vendor.isActive,
              }}
            />
          </div>
        </details>
      </div>

      <div className="card p-0">
        <div className="flex items-center justify-between px-4 pt-4">
          <h2 className="font-semibold text-slate-900 dark:text-slate-100">Cases</h2>
          <div className="flex gap-1.5 text-xs">
            {unpaid.length > 0 && (
              <Link href={`/dashboard/lab-work/labs/${vendor.id}`} className={`rounded-md border px-2.5 py-1 ${show === "unpaid" ? "border-primary-600 bg-primary-600 text-white" : "border-slate-200 dark:border-slate-700"}`}>
                Unpaid ({unpaid.length})
              </Link>
            )}
            <Link href={`/dashboard/lab-work/labs/${vendor.id}?show=all`} className={`rounded-md border px-2.5 py-1 ${show === "all" ? "border-primary-600 bg-primary-600 text-white" : "border-slate-200 dark:border-slate-700"}`}>
              All ({cases.length})
            </Link>
          </div>
        </div>
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Case</th>
                <th>Patient</th>
                <th>Work</th>
                <th>Sent</th>
                <th>Status</th>
                <th className="text-right">Bill</th>
                <th className="text-right">Paid</th>
                <th className="text-right">Due</th>
              </tr>
            </thead>
            <PagedBody>
              {listed.length === 0 ? (
                <tr><td colSpan={8} className="py-10 text-center text-slate-400">No work sent to this lab yet</td></tr>
              ) : (
                listed.map((c) => {
                  const st = LAB_STATUS[c.status as LabStatus] ?? { label: c.status, badge: "badge badge-neutral" };
                  return (
                    <tr key={c.id} className={c.status === "cancelled" ? "opacity-60" : ""}>
                      <td><Link href={`/dashboard/lab-work/${c.id}`} className="font-mono text-xs text-primary-700 hover:underline dark:text-primary-300">LAB-{c.caseNo}</Link></td>
                      <td>{c.patient.name} <span className="font-mono text-[11px] text-slate-400">PIDN-{c.patient.patientNo}</span></td>
                      <td>{c.work}{c.teeth && <span className="text-slate-500"> · {c.teeth}</span>}</td>
                      <td className="whitespace-nowrap">{formatDate(c.sentDate)}</td>
                      <td><span className={st.badge}>{st.label}</span></td>
                      <td className="text-right">{formatCurrency(Number(c.payable))}</td>
                      <td className="text-right">{formatCurrency(Number(c.paid))}</td>
                      <td className="text-right"><PaymentBadge payable={Number(c.payable)} paid={Number(c.paid)} /></td>
                    </tr>
                  );
                })
              )}
            </PagedBody>
          </table>
        </div>
      </div>

      <div className="card p-0">
        <h2 className="px-4 pt-4 font-semibold text-slate-900 dark:text-slate-100">Payments</h2>
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th className="text-right">Amount</th>
                <th>Paid by</th>
                <th>Paid for</th>
                <th>Recorded by</th>
                <th className="text-right"></th>
              </tr>
            </thead>
            <PagedBody>
              {payments.length === 0 ? (
                <tr><td colSpan={6} className="py-10 text-center text-slate-400">No payments yet</td></tr>
              ) : (
                payments.map((p) => {
                  const left = Math.round((Number(p.amount) - Number(p.allocated)) * 100) / 100;
                  return (
                    <tr key={p.id} className={p.reversedAt ? "opacity-60" : ""}>
                      <td className="whitespace-nowrap">{formatDate(p.date)}<div className="font-mono text-[11px] text-slate-400">#{p.id}</div></td>
                      <td className={`text-right font-medium ${p.reversedAt ? "line-through" : ""}`}>{formatCurrency(Number(p.amount))}</td>
                      <td className="text-slate-600 dark:text-slate-300">
                        {METHOD_LABEL[p.method] ?? p.method}
                        {p.reference && <div className="text-[11px] text-slate-400">{p.reference}</div>}
                        {p.chamber && <div className="text-[11px] text-slate-400">{p.chamber.name}</div>}
                      </td>
                      <td className="max-w-[18rem] text-[12px]">
                        {p.reversedAt ? (
                          <span className="text-red-600">Reversed {formatDate(p.reversedAt)}: {p.reverseReason}{p.reversedBy && who.get(p.reversedBy) ? ` (${who.get(p.reversedBy)})` : ""}</span>
                        ) : (
                          <>
                            {p.allocations.map((a) => (
                              <Link key={a.labCase.id} href={`/dashboard/lab-work/${a.labCase.id}`} className="mr-2 inline-block hover:underline">
                                LAB-{a.labCase.caseNo} <span className="text-slate-400">{formatCurrency(Number(a.amount))}</span>
                              </Link>
                            ))}
                            {left > 0 && <span className="text-emerald-700 dark:text-emerald-300">{formatCurrency(left)} credit</span>}
                          </>
                        )}
                        {p.note && <div className="text-slate-400">{p.note}</div>}
                      </td>
                      <td className="text-[12px] text-slate-500">{p.createdBy ? who.get(p.createdBy) ?? "" : ""}</td>
                      <td className="text-right">{!p.reversedAt && isAdmin(user) && <ReversePaymentButton id={p.id} />}</td>
                    </tr>
                  );
                })
              )}
            </PagedBody>
          </table>
        </div>
      </div>
    </div>
  );
}
