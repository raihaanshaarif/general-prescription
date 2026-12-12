import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { canViewPatientPage } from "@/lib/access";
import { resolvePrintLayout, chamberPrintLayout } from "@/lib/print-layout";
import { sanitizeHtml } from "@/lib/sanitize-html";
import { formatCurrency, formatDate } from "@/lib/utils";
import { amountInWords } from "@/lib/amount-words";
import { ReceiptActions } from "./receipt-actions";

const METHOD_LABEL: Record<string, string> = {
  Cash: "Cash",
  Card: "Card",
  MobileBanking: "Mobile banking (bKash / Nagad / Rocket)",
  Check: "Cheque",
  Online: "Online transfer",
};

/** A printable money receipt for one payment. */
export default async function ReceiptPage(props: { params: Promise<{ id: string }>; searchParams: Promise<{ print?: string }> }) {
  const [params, searchParams] = await Promise.all([props.params, props.searchParams]);
  const session = await auth();
  if (!session?.user) redirect("/login");

  const payment = await prisma.paymentTransaction.findUnique({
    where: { id: parseInt(params.id) },
    include: {
      bill: {
        include: {
          patient: { select: { id: true, patientNo: true, name: true, phone: true, address: true } },
          appointment: {
            select: {
              id: true,
              doctorId: true,
              chamber: true,
              doctor: { select: { firstName: true, lastName: true, designation: true } },
            },
          },
        },
      },
    },
  });
  if (!payment || !(await canViewPatientPage(session.user as any, payment.patientId, `print receipt ${payment.id}`))) notFound();

  const [settings, defaultChamber, recordedBy] = await Promise.all([
    prisma.settings.findFirst(),
    prisma.chamber.findFirst({ where: { isDefault: true } }),
    payment.recordedBy
      ? prisma.user.findUnique({ where: { id: payment.recordedBy }, select: { firstName: true, lastName: true } })
      : null,
  ]);

  const appointment = payment.bill.appointment;
  const chamber = appointment?.chamber ?? defaultChamber ?? null;
  // Same header as the doctor's prescription at this chamber, so the receipt matches the pad
  const layout = appointment
    ? await resolvePrintLayout(appointment.doctorId, chamber, settings)
    : chamberPrintLayout(chamber, settings);
  const bill = payment.bill;
  const amount = Number(payment.amount);
  const patient = bill.patient;
  const doctor = appointment?.doctor ? `${appointment.doctor.firstName} ${appointment.doctor.lastName}`.trim() : null;
  const what =
    bill.treatmentType === "investigation"
      ? "Investigations"
      : bill.treatmentType === "treatment_plan"
        ? "Dental treatment"
        : bill.treatmentType;

  return (
    <div className="mx-auto max-w-[720px]">
      <ReceiptActions autoPrint={searchParams.print === "1"} />

      <div className="prescription-paper relative overflow-hidden rounded-lg border border-slate-200 bg-white p-8 text-[13px] text-slate-800 shadow-soft print:border-0 print:shadow-none">
        {payment.reversedAt && (
          <div
            aria-label="Reversed"
            className="pointer-events-none absolute inset-0 flex items-center justify-center text-[64px] font-black tracking-[0.3em] text-red-600/15 -rotate-12"
          >
            REVERSED
          </div>
        )}

        {/* Header */}
        {layout.printHeaderDisabled ? (
          <div style={{ height: `${layout.printHeaderHeight}px` }} />
        ) : layout.printHeaderLeft || layout.printHeaderRight ? (
          <div className="flex items-start justify-between gap-6 border-b-2 border-slate-300 pb-3">
            <div dangerouslySetInnerHTML={{ __html: sanitizeHtml(layout.printHeaderLeft) }} />
            <div className="text-right" dangerouslySetInnerHTML={{ __html: sanitizeHtml(layout.printHeaderRight) }} />
          </div>
        ) : (
          <div className="border-b-2 border-slate-300 pb-3">
            <div className="text-[18px] font-bold">{settings?.companyName || "Dental Clinic"}</div>
            {chamber?.address && <div className="text-slate-500">{chamber.address}</div>}
            {chamber?.phone && <div className="text-slate-500">Phone: {chamber.phone}</div>}
          </div>
        )}

        <div className="mt-5 flex items-end justify-between">
          <h1 className="text-[20px] font-bold uppercase tracking-wide">Money Receipt</h1>
          <div className="text-right text-[12px]">
            <div>
              <span className="text-slate-500">Receipt no. </span>
              <span className="font-mono font-semibold">{payment.receiptNumber}</span>
            </div>
            <div>
              <span className="text-slate-500">Date </span>
              <span className="font-semibold">{formatDate(payment.paymentDate)}</span>
            </div>
          </div>
        </div>

        <table className="mt-5 w-full text-[13px]">
          <tbody className="[&_td]:py-1.5 [&_td:first-child]:w-40 [&_td:first-child]:text-slate-500">
            <tr>
              <td>Received from</td>
              <td className="font-semibold">
                {patient.name} <span className="font-mono text-[11px] font-normal text-slate-500">PIDN-{patient.patientNo}</span>
              </td>
            </tr>
            {patient.phone && (
              <tr>
                <td>Phone</td>
                <td>{patient.phone}</td>
              </tr>
            )}
            <tr>
              <td>For</td>
              <td>
                {what}
                {bill.treatmentDescription && bill.treatmentDescription !== "Treatment Plan" ? `: ${bill.treatmentDescription}` : ""}
                <span className="ml-2 font-mono text-[11px] text-slate-500">{bill.billNumber}</span>
              </td>
            </tr>
            {doctor && (
              <tr>
                <td>Doctor</td>
                <td>{doctor}</td>
              </tr>
            )}
            <tr>
              <td>Paid by</td>
              <td>
                {METHOD_LABEL[payment.paymentMethod] || payment.paymentMethod}
                {payment.transactionRef && <span className="ml-2 font-mono text-[11px] text-slate-500">Ref {payment.transactionRef}</span>}
              </td>
            </tr>
            {payment.note && (
              <tr>
                <td>Note</td>
                <td>{payment.note}</td>
              </tr>
            )}
          </tbody>
        </table>

        <div className="mt-5 flex items-center justify-between rounded-md border border-slate-300 bg-slate-50 px-4 py-3">
          <div>
            <div className="text-[11px] uppercase tracking-wide text-slate-500">Amount received</div>
            <div className="text-[12px] italic text-slate-600">{amountInWords(amount)}</div>
          </div>
          <div className="text-[24px] font-bold">{formatCurrency(amount)}</div>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-3 text-[12px]">
          <div className="rounded border border-slate-200 px-3 py-2">
            <div className="text-slate-500">Bill total</div>
            <div className="font-semibold">{formatCurrency(Number(bill.netAmount))}</div>
          </div>
          <div className="rounded border border-slate-200 px-3 py-2">
            <div className="text-slate-500">Paid so far</div>
            <div className="font-semibold">{formatCurrency(Number(bill.paidAmount))}</div>
          </div>
          <div className="rounded border border-slate-200 px-3 py-2">
            <div className="text-slate-500">Still due</div>
            <div className="font-semibold">{formatCurrency(Number(bill.dueAmount))}</div>
          </div>
        </div>

        {payment.reversedAt && (
          <p className="mt-4 rounded border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-700">
            This payment was reversed on {formatDate(payment.reversedAt)}: {payment.reversalReason}. The amount is not counted as paid.
          </p>
        )}

        <div className="mt-10 flex items-end justify-between text-[12px]">
          <div className="text-slate-500">
            Received by {recordedBy ? `${recordedBy.firstName} ${recordedBy.lastName}`.trim() : "clinic staff"}
          </div>
          <div className="w-48 border-t border-slate-400 pt-1 text-center text-slate-600">Authorised signature</div>
        </div>

        {layout.printFooter && !layout.printHeaderDisabled && (
          <div className="mt-6 border-t border-slate-200 pt-3 text-[11px] text-slate-500" dangerouslySetInnerHTML={{ __html: sanitizeHtml(layout.printFooter) }} />
        )}
      </div>
    </div>
  );
}
