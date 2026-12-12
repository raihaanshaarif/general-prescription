import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Pencil, Printer } from "lucide-react";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { auditView, canAccessPatient, canWriteClinical, isAdmin, isClinicManager } from "@/lib/access";
import { dateKey } from "@/lib/clinic-time";
import { EVENT_LABEL } from "@/lib/lab-cases";
import { METHOD_LABEL } from "@/lib/lab-accounts";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/utils";
import { LabCaseRow, PaymentBadge } from "@/components/lab/lab-case-row";
import { LabPaymentForm, ReversePaymentButton } from "@/components/lab/lab-payment-form";

/** One lab case: where it is, what it costs and has been paid, and everything that happened to it. */
export default async function LabCasePage(props: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const user = session.user as any;
  const id = Number((await props.params).id);
  const c = Number.isInteger(id)
    ? await prisma.labCase.findUnique({
        where: { id },
        include: {
          patient: { select: { id: true, patientNo: true, name: true } },
          doctor: { select: { firstName: true, lastName: true } },
          appointment: { select: { appointmentNo: true } },
          chamber: { select: { name: true } },
          vendor: { select: { id: true, name: true, phone: true } },
          events: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
          allocations: {
            orderBy: { id: "asc" },
            include: { payment: { select: { id: true, date: true, method: true, reference: true, amount: true, reversedAt: true } } },
          },
        },
      })
    : null;
  if (!c || !(await canAccessPatient(user, c.patientId))) notFound();
  await auditView(user, `view lab case LAB-${c.caseNo}`);

  const showMoney = isClinicManager(user);
  const canWrite = canWriteClinical(user);
  const people = await prisma.user.findMany({
    where: { id: { in: Array.from(new Set(c.events.map((e) => e.createdBy).filter((x): x is number => !!x))) } },
    select: { id: true, firstName: true, lastName: true },
  });
  const who = new Map(people.map((p) => [p.id, `${p.firstName} ${p.lastName}`.trim()]));
  const chambers = showMoney ? await prisma.chamber.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }) : [];
  const payable = Number(c.payable);
  const paid = Number(c.paid);
  const due = Math.max(0, Math.round((payable - paid) * 100) / 100);
  // Staff see the work's progress; payments are for doctors and admins
  const visibleEvents = c.events.filter((e) => showMoney || !["payment", "payment reversed"].includes(e.action));

  return (
    <div className="space-y-4">
      <div className="page-header flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link href="/dashboard/lab-work" className="mb-1 inline-flex items-center gap-1 text-[12px] text-slate-500 hover:underline">
            <ArrowLeft size={12} /> Lab Work
          </Link>
          <h1 className="page-title">LAB-{c.caseNo}: {c.work}{c.teeth ? ` (${c.teeth})` : ""}</h1>
          <p className="page-subtitle">
            {c.patient.name} · PIDN-{c.patient.patientNo} · {c.vendor.name}
          </p>
        </div>
        <div className="flex gap-2">
          <Link href={`/dashboard/lab-work/${c.id}/slip`} className="btn-secondary btn-sm">
            <Printer size={14} /> Lab slip
          </Link>
          {canWrite && c.status !== "cancelled" && (
            <Link href={`/dashboard/lab-work/${c.id}/edit`} className="btn-secondary btn-sm">
              <Pencil size={14} /> Edit
            </Link>
          )}
        </div>
      </div>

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
            <tbody>
              <LabCaseRow
                showMoney={showMoney}
                canWrite={canWrite}
                c={{
                  id: c.id,
                  caseNo: c.caseNo,
                  patientId: c.patient.id,
                  patientNo: c.patient.patientNo,
                  patientName: c.patient.name,
                  doctorName: `${c.doctor.firstName} ${c.doctor.lastName}`.trim(),
                  appointmentId: c.appointmentId,
                  appointmentNo: c.appointment?.appointmentNo ?? null,
                  vendorId: c.vendorId,
                  vendorName: c.vendor.name,
                  work: c.work,
                  teeth: c.teeth,
                  shade: c.shade ?? "",
                  instructions: c.instructions ?? "",
                  payable,
                  paid,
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
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {showMoney && (
          <div className="card space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-slate-900 dark:text-slate-100">Lab bill</h2>
              <PaymentBadge payable={payable} paid={paid} />
            </div>
            <dl className="grid grid-cols-2 gap-y-1 text-sm">
              <dt className="text-slate-500">Price</dt>
              <dd className="text-right">{formatCurrency(Number(c.cost))}</dd>
              {Number(c.extraCharges) > 0 && (
                <>
                  <dt className="text-slate-500">Remake charges</dt>
                  <dd className="text-right">{formatCurrency(Number(c.extraCharges))}</dd>
                </>
              )}
              {c.status === "cancelled" && (
                <>
                  <dt className="text-slate-500">Cancelled: still charged</dt>
                  <dd className="text-right">{formatCurrency(Number(c.cancelCharge ?? 0))}</dd>
                </>
              )}
              <dt className="font-medium">Owed to {c.vendor.name}</dt>
              <dd className="text-right font-medium">{formatCurrency(payable)}</dd>
              <dt className="text-slate-500">Paid</dt>
              <dd className="text-right">{formatCurrency(paid)}</dd>
              <dt className="font-semibold">Due</dt>
              <dd className={`text-right font-semibold ${due > 0 ? "text-red-600 dark:text-red-300" : ""}`}>{formatCurrency(due)}</dd>
            </dl>
            {c.allocations.length > 0 && (
              <table className="w-full text-[13px]">
                <tbody>
                  {c.allocations.map((a) => (
                    <tr key={a.id} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="py-1">{formatDate(a.payment.date)}</td>
                      <td className="py-1 text-slate-500">
                        {METHOD_LABEL[a.payment.method] ?? a.payment.method}
                        {a.payment.reference ? ` · ${a.payment.reference}` : ""}
                        {Number(a.payment.amount) !== Number(a.amount) && <span className="text-[11px]"> (part of {formatCurrency(Number(a.payment.amount))})</span>}
                      </td>
                      <td className="py-1 text-right">{formatCurrency(Number(a.amount))}</td>
                      <td className="py-1 text-right">{isAdmin(user) && <ReversePaymentButton id={a.payment.id} />}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {due > 0 && (
              <LabPaymentForm
                vendorId={c.vendorId}
                vendorName={c.vendor.name}
                due={due}
                credit={0}
                fixedCaseIds={[c.id]}
                chambers={chambers}
                defaultChamberId={c.chamberId}
                today={dateKey()}
              />
            )}
            <p className="text-[11px] text-slate-400">
              <Link href={`/dashboard/lab-work/labs/${c.vendorId}`} className="hover:underline">All of {c.vendor.name}&apos;s cases and payments</Link>
            </p>
          </div>
        )}

        <div className="card space-y-3">
          <h2 className="font-semibold text-slate-900 dark:text-slate-100">History</h2>
          <ol className="space-y-2 text-sm">
            {visibleEvents.map((e) => (
              <li key={e.id} className="flex gap-3">
                <span className="w-32 shrink-0 text-[12px] text-slate-500">{formatDateTime(e.createdAt)}</span>
                <span className="flex-1">
                  <span className="font-medium text-slate-800 dark:text-slate-100">{EVENT_LABEL[e.action] ?? e.action}</span>
                  {e.amount !== null && showMoney && <span className="text-slate-600 dark:text-slate-300"> {formatCurrency(Number(e.amount))}</span>}
                  {e.note && <span className="block text-[12px] text-slate-500">{e.note}</span>}
                  {e.createdBy && who.get(e.createdBy) && <span className="block text-[11px] text-slate-400">{who.get(e.createdBy)}</span>}
                </span>
              </li>
            ))}
          </ol>
          <dl className="grid grid-cols-2 gap-y-1 border-t border-slate-100 pt-2 text-[13px] dark:border-slate-800">
            <dt className="text-slate-500">Doctor</dt>
            <dd>{`${c.doctor.firstName} ${c.doctor.lastName}`.trim()}</dd>
            {c.chamber && (
              <>
                <dt className="text-slate-500">Chamber</dt>
                <dd>{c.chamber.name}</dd>
              </>
            )}
            {c.shade && (
              <>
                <dt className="text-slate-500">Shade</dt>
                <dd>{c.shade}</dd>
              </>
            )}
            {c.instructions && (
              <>
                <dt className="text-slate-500">Instructions</dt>
                <dd className="whitespace-pre-line">{c.instructions}</dd>
              </>
            )}
          </dl>
        </div>
      </div>
    </div>
  );
}
