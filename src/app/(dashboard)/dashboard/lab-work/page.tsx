import Link from "next/link";
import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { FlaskConical, Building } from "lucide-react";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { auditView, canWriteClinical, isClinicManager, patientScope } from "@/lib/access";
import { getActiveChamberId } from "@/lib/active-chamber";
import { clinicDayStart, dateKey } from "@/lib/clinic-time";
import { parseSearch } from "@/lib/search";
import { formatCurrency } from "@/lib/utils";
import { PagedBody } from "@/components/pagination";
import { LabCaseRow } from "@/components/lab/lab-case-row";

const TABS = [
  { key: "open", label: "At the lab" },
  { key: "overdue", label: "Overdue" },
  { key: "trial", label: "Back for trial" },
  { key: "received", label: "Back, to fit" },
  { key: "fitted", label: "Fitted" },
  { key: "cancelled", label: "Cancelled" },
  { key: "all", label: "All" },
] as const;
type Tab = (typeof TABS)[number]["key"];

/** Every piece of work at a dental lab: what is out, what is late, what is back and waiting to be fitted. */
export default async function LabWorkPage(props: { searchParams: Promise<{ tab?: string; q?: string }> }) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const user = session.user as any;
  await auditView(user, "view /dashboard/lab-work");
  const sp = await props.searchParams;
  const tab: Tab = TABS.some((t) => t.key === sp.tab) ? (sp.tab as Tab) : "open";
  const q = (sp.q ?? "").trim();
  const ids = parseSearch(q);
  const labId = q.match(/^lab[\s\-#:]*(\d{1,9})$/i);
  const chamberId = await getActiveChamberId();
  const todayStart = clinicDayStart(dateKey());

  const base: Prisma.LabCaseWhereInput = {
    patient: patientScope(user),
    ...(chamberId && { OR: [{ chamberId }, { chamberId: null }] }),
  };
  const tabWhere: Record<Tab, Prisma.LabCaseWhereInput> = {
    open: { status: "sent" },
    overdue: { status: "sent", dueDate: { lt: todayStart } },
    trial: { status: "trial" },
    received: { status: "received" },
    fitted: { status: "fitted" },
    cancelled: { status: "cancelled" },
    all: {},
  };
  const search: Prisma.LabCaseWhereInput = labId
    ? { caseNo: Number(labId[1]) }
    : q
    ? {
        OR: [
          ...(ids.id !== null && ids.kind !== "appointment" ? [{ patient: { patientNo: ids.id } }] : []),
          ...(ids.id !== null && ids.kind !== "patient" ? [{ appointment: { appointmentNo: ids.id } }] : []),
          { patient: { name: { contains: q, mode: "insensitive" } } },
          { patient: { phone: { contains: q } } },
          { vendor: { name: { contains: q, mode: "insensitive" } } },
          { work: { contains: q, mode: "insensitive" } },
          { teeth: { contains: q } },
        ],
      }
    : {};

  const monthStart = clinicDayStart(`${dateKey().slice(0, 7)}-01`);
  const [cases, counts, overdue, monthCost, owed] = await Promise.all([
    prisma.labCase.findMany({
      where: { AND: [base, tabWhere[tab], search] },
      include: {
        patient: { select: { id: true, patientNo: true, name: true, phone: true } },
        doctor: { select: { firstName: true, lastName: true } },
        appointment: { select: { appointmentNo: true } },
        vendor: { select: { name: true } },
      },
      orderBy: tab === "open" || tab === "overdue" ? [{ dueDate: { sort: "asc", nulls: "last" } }, { sentDate: "asc" }] : [{ sentDate: "desc" }],
      take: 1000,
    }),
    prisma.labCase.groupBy({ by: ["status"], where: base, _count: true }),
    prisma.labCase.count({ where: { AND: [base, tabWhere.overdue] } }),
    prisma.labCase.aggregate({ where: { AND: [base, { sentDate: { gte: monthStart } }] }, _sum: { payable: true } }),
    prisma.labCase.aggregate({ _sum: { payable: true, paid: true } }),
  ]);
  const count = (s: string) => counts.find((c) => c.status === s)?._count ?? 0;
  const showMoney = isClinicManager(user);
  // Owed across the whole clinic: labs are paid by the clinic, not by chamber
  const owedTotal = Math.max(0, Number(owed._sum.payable ?? 0) - Number(owed._sum.paid ?? 0));
  const canWrite = canWriteClinical(user);
  const href = (t: Tab) => `/dashboard/lab-work?${new URLSearchParams({ ...(t !== "open" && { tab: t }), ...(q && { q }) })}`;

  const stat = (label: string, value: string | number, tone = "text-slate-900 dark:text-slate-100") => (
    <div className="stat-card">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">{label}</p>
      <p className={`text-xl font-bold ${tone}`}>{value}</p>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="page-header flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="page-title">Lab Work</h1>
          <p className="page-subtitle">Crowns, bridges, dentures and other work sent to a lab</p>
        </div>
        <div className="flex gap-2">
          {showMoney && (
            <Link href="/dashboard/lab-work/labs" className="btn-secondary btn-sm">
              <Building size={14} /> Labs and payments
            </Link>
          )}
          {canWrite && (
            <Link href="/dashboard/lab-work/new" className="btn-primary btn-sm">
              <FlaskConical size={14} /> Send to lab
            </Link>
          )}
        </div>
      </div>

      <div className={`grid grid-cols-2 gap-3 ${showMoney ? "lg:grid-cols-6" : "lg:grid-cols-4"}`}>
        {stat("At the lab", count("sent"), "text-amber-700 dark:text-amber-300")}
        {stat("Overdue", overdue, overdue ? "text-red-600 dark:text-red-300" : "text-slate-500")}
        {stat("Back for trial", count("trial"), "text-sky-700 dark:text-sky-300")}
        {stat("Back, to fit", count("received"), "text-primary-700 dark:text-primary-300")}
        {showMoney && stat("Lab work this month", formatCurrency(Number(monthCost._sum.payable ?? 0)))}
        {showMoney && (
          <Link href="/dashboard/lab-work/labs" className="stat-card hover:border-primary-300">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Owed to labs</p>
            <p className={`text-xl font-bold ${owedTotal > 0 ? "text-red-600 dark:text-red-300" : "text-slate-500"}`}>{formatCurrency(owedTotal)}</p>
          </Link>
        )}
      </div>

      <form method="get" action="/dashboard/lab-work" className="card flex flex-wrap items-center gap-3">
        {tab !== "open" && <input type="hidden" name="tab" value={tab} />}
        <div className="flex flex-wrap gap-1.5">
          {TABS.map((t) => (
            <Link
              key={t.key}
              href={href(t.key)}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                tab === t.key
                  ? "border-primary-600 bg-primary-600 text-white"
                  : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              {t.label}
              {t.key === "overdue" && overdue > 0 && <span className="ml-1 rounded-full bg-red-600 px-1.5 text-[10px] text-white">{overdue}</span>}
            </Link>
          ))}
        </div>
        <input name="q" defaultValue={q} className="form-input min-w-[12rem] flex-1" placeholder="Patient, phone, PIDN, LAB-no, lab, work or tooth" aria-label="Search lab work" />
        <button type="submit" className="btn-secondary btn-sm">Search</button>
      </form>

      <div className="card p-0">
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Case</th>
                <th>Patient</th>
                <th>Work</th>
                <th>Lab</th>
                <th>Sent</th>
                <th>Due back</th>
                {showMoney && <th className="text-right">Lab bill</th>}
                <th>Status</th>
                <th className="text-right">Next step</th>
              </tr>
            </thead>
            <PagedBody>
              {cases.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    {q ? "Nothing matches" : tab === "overdue" ? "Nothing is late" : "No lab work here"}
                  </td>
                </tr>
              ) : (
                cases.map((c) => (
                  <LabCaseRow
                    key={c.id}
                    showMoney={showMoney}
                    canWrite={canWrite}
                    c={{
                      id: c.id,
                      patientId: c.patient.id,
                      patientNo: c.patient.patientNo,
                      patientName: c.patient.name,
                      doctorName: `${c.doctor.firstName} ${c.doctor.lastName}`.trim(),
                      appointmentId: c.appointmentId,
                      appointmentNo: c.appointment?.appointmentNo ?? null,
                      caseNo: c.caseNo,
                      vendorId: c.vendorId,
                      vendorName: c.vendor.name,
                      work: c.work,
                      teeth: c.teeth,
                      shade: c.shade ?? "",
                      instructions: c.instructions ?? "",
                      payable: Number(c.payable),
                      paid: Number(c.paid),
                      status: c.status,
                      sentDate: dateKey(c.sentDate),
                      dueDate: c.dueDate ? dateKey(c.dueDate) : "",
                      receivedDate: c.receivedDate ? dateKey(c.receivedDate) : "",
                      fittedDate: c.fittedDate ? dateKey(c.fittedDate) : "",
                      remakeCount: c.remakeCount,
                      remakeReason: c.remakeReason ?? "",
                      today: dateKey(),
                    }}
                  />
                ))
              )}
            </PagedBody>
          </table>
        </div>
      </div>
    </div>
  );
}
