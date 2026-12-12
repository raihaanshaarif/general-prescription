import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { rawPrisma } from "@/lib/db";
import { invoiceLabel, receiptLabel } from "@/lib/platform-billing";
import { BillingLetterhead, day, taka } from "@/components/superadmin/billing-print";
import { ReceiptActions } from "../../../../dashboard/billing/receipt/[id]/receipt-actions";

/** A printable receipt for money a clinic paid. */
export default async function PlatformReceiptPage(props: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if ((session?.user as { userType?: string } | undefined)?.userType !== "superadmin") redirect("/login");
  const id = Number((await props.params).id);
  const p = Number.isInteger(id)
    ? await rawPrisma.platformPayment.findUnique({
        where: { id },
        include: { license: { select: { clinicName: true } }, allocations: { include: { invoice: { select: { invoiceNo: true, description: true } } } } },
      })
    : null;
  if (!p) notFound();
  const credit = Number(p.amount) - Number(p.allocated);

  return (
    <div className="mx-auto max-w-2xl">
      <ReceiptActions autoPrint={false} label="Print receipt" backTo="/superadmin/billing" />
      <div className="bg-white p-8 text-slate-900 shadow-card print:p-0 print:shadow-none">
        <BillingLetterhead title={p.reversedAt ? "RECEIPT (REVERSED)" : "MONEY RECEIPT"} number={receiptLabel(p.receiptNo)} />
        <div className="mt-4 grid grid-cols-2 gap-4 text-[13px]">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-slate-500">Received from</p>
            <p className="font-semibold">{p.license.clinicName}</p>
          </div>
          <div className="text-right">
            <p>Date: <strong>{day(p.date)}</strong></p>
            <p>By: <strong>{p.method}</strong>{p.reference ? ` (${p.reference})` : ""}</p>
          </div>
        </div>
        <p className="mt-6 text-2xl font-bold">{taka(Number(p.amount))}</p>
        <table className="mt-4 w-full text-[13px]">
          <tbody>
            {p.allocations.map((a) => (
              <tr key={a.id} className="border-b border-slate-200">
                <td className="py-1.5">{invoiceLabel(a.invoice.invoiceNo)}: {a.invoice.description}</td>
                <td className="py-1.5 text-right">{taka(Number(a.amount))}</td>
              </tr>
            ))}
            {credit > 0.004 && !p.reversedAt && (
              <tr>
                <td className="py-1.5">Credit for the next invoice</td>
                <td className="py-1.5 text-right">{taka(credit)}</td>
              </tr>
            )}
          </tbody>
        </table>
        {p.note && <p className="mt-3 text-[13px] text-slate-600">{p.note}</p>}
        {p.reversedAt && <p className="mt-3 text-[13px] text-red-700">This payment was reversed: {p.reverseReason}</p>}
        <div className="mt-16 w-56 border-t border-slate-400 pt-1 text-center text-[12px] text-slate-600">Received by</div>
      </div>
    </div>
  );
}
