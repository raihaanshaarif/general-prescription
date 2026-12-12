import { prisma } from "@/lib/db";
import { lockLedger, syncLedgerTotals } from "@/lib/ledger";
import { calculateDueAmount, determineBillStatus, roundCurrency } from "@/lib/ledger-calculations";
import { formatInvestigation, investigationBillTotal, type InvestigationItem } from "@/lib/investigations";
import { dateStamp } from "@/lib/clinic-time";

/**
 * Keeps a visit's investigation bill in step with the tests marked "Done here"
 * on its prescription. Tests the patient does elsewhere are never billed.
 *
 * - Something done here: the visit's investigation bill is created or updated.
 * - Nothing done here any more: the bill is removed, unless money has already
 *   been collected or adjusted against it, in which case it is left alone.
 */
export async function syncInvestigationBill(appointmentId: number, patientId: number, items: InvestigationItem[]) {
  const billed = items.filter((item) => item.doneHere);
  const description = billed.map(formatInvestigation).join("; ");
  await syncVisitBill(appointmentId, patientId, "investigation", investigationBillTotal(billed), description);
}

const BILL_PREFIX = { investigation: "INV", consultation: "CON" } as const;

/**
 * Keeps one bill of the given kind on a visit at `amount`. An amount of 0 removes
 * the bill unless money was already collected or adjusted against it.
 */
export async function syncVisitBill(
  appointmentId: number,
  patientId: number,
  kind: keyof typeof BILL_PREFIX,
  amount: number,
  description: string
) {
  const subtotal = roundCurrency(amount);

  await prisma.$transaction(async (tx) => {
    const existingBill = await tx.bill.findFirst({
      where: { appointmentId, treatmentType: kind },
    });
    if (!existingBill && subtotal <= 0) return;

    const ledger = await tx.patientLedger.upsert({
      where: { patientId },
      update: {},
      create: { patientId },
    });
    await lockLedger(tx, ledger.id);

    if (subtotal <= 0) {
      if (!existingBill) return;
      const [payments, adjustments] = await Promise.all([
        tx.paymentTransaction.count({ where: { billId: existingBill.id } }),
        tx.billAdjustment.count({ where: { billId: existingBill.id } }),
      ]);
      if (payments === 0 && adjustments === 0 && Number(existingBill.paidAmount) === 0) {
        await tx.bill.delete({ where: { id: existingBill.id } });
        await syncLedgerTotals(tx, ledger.id);
      }
      return;
    }

    const treatmentDescription = description.slice(0, 500);

    if (existingBill) {
      const paidAmount = roundCurrency(Number(existingBill.paidAmount));
      // Approved adjustments lower what is due; recomputing from net - paid alone would erase them.
      const adjusted = roundCurrency(
        Number(
          (
            await tx.billAdjustment.aggregate({
              where: { billId: existingBill.id, status: "approved" },
              _sum: { adjustmentAmount: true },
            })
          )._sum.adjustmentAmount ?? 0
        )
      );
      const discount = existingBill.discountType === "fixed" ? Math.min(Number(existingBill.discountValue), subtotal) : 0;
      const netAmount = roundCurrency(subtotal - discount);
      await tx.bill.update({
        where: { id: existingBill.id },
        data: {
          treatmentDescription,
          subtotal,
          discountType: "fixed",
          discountValue: discount,
          netAmount,
          dueAmount: roundCurrency(calculateDueAmount(netAmount, paidAmount + adjusted)),
          billStatus: determineBillStatus(netAmount, paidAmount + adjusted, existingBill.billStatus === "written-off"),
        },
      });
    } else {
      const billDate = new Date();
      const billPrefix = `${BILL_PREFIX[kind]}-${dateStamp(billDate)}`;
      const lastBill = await tx.bill.findFirst({
        where: { billNumber: { startsWith: billPrefix } },
        orderBy: { billNumber: "desc" },
        select: { billNumber: true },
      });
      const lastSequence = lastBill?.billNumber ? parseInt(lastBill.billNumber.split("-").pop() || "0", 10) : 0;
      await tx.bill.create({
        data: {
          billNumber: `${billPrefix}-${String(lastSequence + 1).padStart(3, "0")}`,
          patientId,
          ledgerId: ledger.id,
          appointmentId,
          treatmentType: kind,
          treatmentDescription,
          treatmentStartDate: billDate,
          subtotal,
          discountType: "fixed",
          discountValue: 0,
          netAmount: subtotal,
          paidAmount: 0,
          dueAmount: subtotal,
          billStatus: determineBillStatus(subtotal, 0, false),
        },
      });
    }

    await syncLedgerTotals(tx, ledger.id);
  });
}

const VISIT_LABEL: Record<string, string> = { new: "New visit", follow_up: "Follow-up", report: "Report showing" };

/**
 * Keeps a visit's consultation bill at the doctor's fee for its visit type.
 * A cancelled visit, or a fee of 0, has no consultation bill.
 */
export async function syncConsultationBill(appointmentId: number) {
  const appt = await prisma.appointment.findUnique({
    where: { id: appointmentId },
    select: {
      patientId: true,
      visitType: true,
      status: true,
      doctor: { select: { firstName: true, lastName: true, consultationFee: true, followUpFee: true, reportFee: true } },
    },
  });
  if (!appt) return;
  const d = appt.doctor;
  const fee =
    appt.status === "Cancelled"
      ? 0
      : Number(appt.visitType === "follow_up" ? d.followUpFee : appt.visitType === "report" ? d.reportFee : d.consultationFee);
  const description = `Consultation (${VISIT_LABEL[appt.visitType] ?? appt.visitType}) - ${`${d.firstName} ${d.lastName}`.trim()}`;
  await syncVisitBill(appointmentId, appt.patientId, "consultation", fee, description);
}
