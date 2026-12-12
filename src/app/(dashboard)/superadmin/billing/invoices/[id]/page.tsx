import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { rawPrisma } from "@/lib/db";
import { invoiceLabel, receiptLabel } from "@/lib/platform-billing";
import { BillingLetterhead, day, taka } from "@/components/superadmin/billing-print";
import { ReceiptActions } from "../../../../dashboard/billing/receipt/[id]/receipt-actions";

/** A printable invoice to a clinic. */
export default async function PlatformInvoicePage(props: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if ((session?.user as { userType?: string } | undefined)?.userType !== "superadmin") redirect("/login");
  const id = Number((await props.params).id);
  const inv = Number.isInteger(id)
    ? await rawPrisma.platformInvoice.findUnique({
        where: { id },
        include: {
          license: { select: { clinicName: true, users: { where: { userType: "admin", isSupport: false }, select: { firstName: true, lastName: true, phone: true, email: true }, take: 1, orderBy: { id: "asc" } } } },
          allocations: { include: { payment: { select: { receiptNo: true, date: true, method: true, reversedAt: true } } } },
        },
      })
    : null;
  if (!inv) notFound();
  const settings = await rawPrisma.platformSettings.findUnique({ where: { id: 1 } });
  const owner = inv.license.users[0];
  const due = Math.max(0, Number(inv.total) - Number(inv.paid));

  return (
    <div className="mx-auto max-w-2xl">
      <ReceiptActions autoPrint={false} label="Print invoice" backTo="/superadmin/billing" />
      <div className="bg-white p-8 text-slate-900 shadow-card print:p-0 print:shadow-none">
        <BillingLetterhead title={inv.voidedAt ? "INVOICE (VOID)" : "INVOICE"} number={invoiceLabel(inv.invoiceNo)} />
        <div className="mt-4 grid grid-cols-2 gap-4 text-[13px]">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-slate-500">Bill to</p>
            <p className="font-semibold">{inv.license.clinicName}</p>
            {owner && <p>{`${owner.firstName} ${owner.lastName}`.trim()}</p>}
            {owner?.phone && <p>{owner.phone}</p>}
            {owner?.email && <p>{owner.email}</p>}
          </div>
          <div className="text-right">
            <p>Date: <strong>{day(inv.issueDate)}</strong></p>
            <p>Due: <strong>{day(inv.dueDate)}</strong></p>
          </div>
        </div>
        <table className="mt-5 w-full border-collapse text-[14px]">
          <thead>
            <tr className="border-b border-slate-300 text-left text-[12px] uppercase text-slate-500">
              <th className="py-2">Description</th>
              <th className="py-2 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-slate-200">
              <td className="py-2">{inv.description}{inv.note && <div className="text-[12px] text-slate-500">{inv.note}</div>}</td>
              <td className="py-2 text-right">{taka(Number(inv.amount))}</td>
            </tr>
            {Number(inv.discount) > 0 && (
              <tr className="border-b border-slate-200">
                <td className="py-2">Discount</td>
                <td className="py-2 text-right">− {taka(Number(inv.discount))}</td>
              </tr>
            )}
            <tr className="font-semibold">
              <td className="py-2 text-right">Total</td>
              <td className="py-2 text-right">{taka(Number(inv.amount) - Number(inv.discount))}</td>
            </tr>
            {inv.allocations.map((a) => (
              <tr key={a.id} className="text-[13px] text-slate-600">
                <td className="py-1 text-right">Paid {day(a.payment.date)} ({a.payment.method}, {receiptLabel(a.payment.receiptNo)})</td>
                <td className="py-1 text-right">− {taka(Number(a.amount))}</td>
              </tr>
            ))}
            <tr className="text-[15px] font-bold">
              <td className="py-2 text-right">{inv.voidedAt ? "Void" : due > 0 ? "Amount due" : "Paid in full"}</td>
              <td className="py-2 text-right">{inv.voidedAt ? "-" : taka(due)}</td>
            </tr>
          </tbody>
        </table>
        {inv.voidedAt && <p className="mt-3 text-[13px] text-red-700">This invoice was voided: {inv.voidReason}</p>}
        {settings?.paymentNote && !inv.voidedAt && due > 0 && (
          <div className="mt-6 rounded border border-slate-300 p-3 text-[13px]">
            <p className="mb-1 font-semibold">How to pay</p>
            <p className="whitespace-pre-line">{settings.paymentNote}</p>
          </div>
        )}
      </div>
    </div>
  );
}
