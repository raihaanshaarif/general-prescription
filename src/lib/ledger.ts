import { prisma } from "./db";
import { billStatusFromDue, roundCurrency } from "./ledger-calculations";
import { dateStamp } from "@/lib/clinic-time";

// The extended client's transaction type (money fields are numbers there).
type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

/**
 * Recompute a patient's ledger totals from the bills and write-offs themselves,
 * so concurrent writers can never leave stale running totals behind.
 * Due = what the bills still say is due. Payments, approved adjustments and write-offs have all
 * already lowered the bills themselves (a write-off is applied to the bills as it is made).
 */
export async function syncLedgerTotals(tx: Tx, ledgerId: number) {
  const [bills, writeOffs] = await Promise.all([
    tx.bill.aggregate({ where: { ledgerId }, _sum: { netAmount: true, paidAmount: true, dueAmount: true } }),
    tx.writeOff.aggregate({ where: { ledgerId }, _sum: { totalAmount: true } }),
  ]);
  const totalWrittenOffAmount = roundCurrency(Number(writeOffs._sum.totalAmount ?? 0));
  return tx.patientLedger.update({
    where: { id: ledgerId },
    data: {
      totalBilledAmount: roundCurrency(Number(bills._sum.netAmount ?? 0)),
      totalPaidAmount: roundCurrency(Number(bills._sum.paidAmount ?? 0)),
      totalWrittenOffAmount,
      totalDueAmount: roundCurrency(Math.max(0, Number(bills._sum.dueAmount ?? 0))),
    },
  });
}

/** Row-lock the ledger for the rest of the transaction so ledger updates for one patient run one at a time. Returns the ledger as it was. */
export function lockLedger(tx: Tx, ledgerId: number) {
  return tx.patientLedger.update({ where: { id: ledgerId }, data: { updatedAt: new Date() } });
}

export class PaymentError extends Error {}

/**
 * Record a payment against a bill atomically. The due check and the increment
 * happen in one conditional UPDATE, so two simultaneous payments cannot both
 * pass the check or overwrite each other.
 */
export async function recordBillPayment(input: {
  billId: number;
  amount: number;
  paymentMethod: string;
  paymentDate: string | Date;
  note?: string | null;
  transactionRef?: string | null;
  userId: number;
}) {
  const amount = roundCurrency(input.amount);
  if (!(amount > 0)) throw new PaymentError("Payment amount must be greater than zero");

  return prisma.$transaction(async (tx) => {
    const bill = await tx.bill.findUnique({ where: { id: input.billId }, include: { ledger: true } });
    if (!bill) throw new PaymentError("Bill not found");
    const previous = await lockLedger(tx, bill.ledgerId);
    if (bill.ledger.accountStatus === "suspended") {
      throw new PaymentError(`Patient account is suspended until ${bill.ledger.suspendedUntil}`);
    }

    const { count } = await tx.bill.updateMany({
      where: { id: bill.id, dueAmount: { gte: amount } },
      data: { paidAmount: { increment: amount }, dueAmount: { decrement: amount } },
    });
    if (count === 0) throw new PaymentError("Payment amount exceeds due amount");

    const after = await tx.bill.findUniqueOrThrow({ where: { id: bill.id } });
    const updatedBill = await tx.bill.update({
      where: { id: bill.id },
      data: { billStatus: billStatusFromDue(Number(after.netAmount), Number(after.dueAmount), after.billStatus === "written-off") },
    });

    const receiptNumber = `RCP-${dateStamp()}-${bill.id}-${Date.now()}`;
    const paymentTransaction = await tx.paymentTransaction.create({
      data: {
        receiptNumber,
        billId: bill.id,
        patientId: bill.patientId,
        ledgerId: bill.ledgerId,
        amount,
        paymentMethod: input.paymentMethod,
        paymentDate: new Date(input.paymentDate),
        note: input.note || null,
        transactionRef: input.transactionRef || null,
        recordedBy: input.userId,
      },
    });

    const updatedLedger = await syncLedgerTotals(tx, bill.ledgerId);

    await tx.ledgerAudit.create({
      data: {
        ledgerId: bill.ledgerId,
        action: "payment-received",
        amount,
        previousBalance: previous.totalDueAmount,
        newBalance: updatedLedger.totalDueAmount,
        relatedBillId: bill.id,
        relatedPaymentId: paymentTransaction.id,
        performedBy: input.userId,
        details: JSON.stringify({ billNumber: bill.billNumber, paymentMethod: input.paymentMethod, receiptNumber }),
      },
    });

    return { paymentTransaction, updatedBill, updatedLedger };
  });
}

/**
 * Reverse a payment that was recorded by mistake. The payment row stays, marked
 * reversed with who and why, and the bill and ledger get the money back as due.
 */
export async function reversePayment(input: { paymentId: number; reason: string; userId: number }) {
  const reason = input.reason.trim();
  if (reason.length < 3) throw new PaymentError("Give a reason for the reversal");

  return prisma.$transaction(async (tx) => {
    const payment = await tx.paymentTransaction.findUnique({ where: { id: input.paymentId }, include: { bill: true } });
    if (!payment) throw new PaymentError("Payment not found");
    if (payment.reversedAt) throw new PaymentError("This payment was already reversed");
    const previous = await lockLedger(tx, payment.ledgerId);
    const amount = roundCurrency(Number(payment.amount));

    const { count } = await tx.bill.updateMany({
      where: { id: payment.billId, paidAmount: { gte: amount } },
      data: { paidAmount: { decrement: amount }, dueAmount: { increment: amount } },
    });
    if (count === 0) throw new PaymentError("The bill no longer shows this payment as paid");

    const after = await tx.bill.findUniqueOrThrow({ where: { id: payment.billId } });
    await tx.bill.update({
      where: { id: payment.billId },
      data: {
        billStatus: billStatusFromDue(Number(after.netAmount), Number(after.dueAmount), after.billStatus === "written-off"),
        settledAt: null,
      },
    });

    const reversed = await tx.paymentTransaction.update({
      where: { id: payment.id },
      data: { reversedAt: new Date(), reversedBy: input.userId, reversalReason: reason },
    });

    const updatedLedger = await syncLedgerTotals(tx, payment.ledgerId);
    await tx.ledgerAudit.create({
      data: {
        ledgerId: payment.ledgerId,
        action: "payment-reversed",
        amount,
        previousBalance: previous.totalDueAmount,
        newBalance: updatedLedger.totalDueAmount,
        relatedBillId: payment.billId,
        relatedPaymentId: payment.id,
        performedBy: input.userId,
        details: JSON.stringify({ billNumber: payment.bill.billNumber, receiptNumber: payment.receiptNumber, reason }),
      },
    });

    return { payment: reversed, bill: after, ledger: updatedLedger };
  });
}

/**
 * Approve a pending adjustment (discount, waiver or correction) and take it off its bill.
 * The conditional updates make a second click, or a payment that already lowered the due,
 * fail instead of applying twice.
 */
export async function approveAdjustment(input: { adjustmentId: number; userId: number; notes?: string | null }) {
  return prisma.$transaction(async (tx) => {
    const adjustment = await tx.billAdjustment.findUnique({ where: { id: input.adjustmentId }, include: { bill: true } });
    if (!adjustment) throw new PaymentError("Adjustment not found");
    const amount = roundCurrency(Number(adjustment.adjustmentAmount));
    const previous = await lockLedger(tx, adjustment.ledgerId);

    const approved = await tx.billAdjustment.updateMany({
      where: { id: adjustment.id, status: "pending" },
      data: { status: "approved", approvedBy: input.userId, approvedAt: new Date(), approvalNotes: input.notes || null, implementedAt: new Date() },
    });
    if (approved.count === 0) throw new PaymentError("Adjustment is no longer pending");

    const applied = await tx.bill.updateMany({
      where: { id: adjustment.billId, dueAmount: { gte: amount } },
      data: { dueAmount: { decrement: amount } },
    });
    if (applied.count === 0) throw new PaymentError("Adjustment amount exceeds the bill's current due amount");

    const after = await tx.bill.findUniqueOrThrow({ where: { id: adjustment.billId } });
    const status = billStatusFromDue(Number(after.netAmount), Number(after.dueAmount), after.billStatus === "written-off");
    const bill = await tx.bill.update({
      where: { id: adjustment.billId },
      data: { billStatus: status, ...(status === "settled" && !after.settledAt ? { settledAt: new Date() } : {}) },
    });
    const ledger = await syncLedgerTotals(tx, adjustment.ledgerId);

    await tx.ledgerAudit.create({
      data: {
        ledgerId: adjustment.ledgerId,
        action: "adjustment-approved",
        amount,
        previousBalance: previous.totalDueAmount,
        newBalance: ledger.totalDueAmount,
        relatedBillId: adjustment.billId,
        relatedAdjustmentId: adjustment.id,
        performedBy: input.userId,
        details: JSON.stringify({
          billNumber: adjustment.bill.billNumber,
          adjustmentType: adjustment.adjustmentType,
          adjustmentNumber: adjustment.adjustmentNumber,
          reason: adjustment.adjustmentReason,
          approvalNotes: input.notes || null,
        }),
      },
    });
    return { adjustment: await tx.billAdjustment.findUniqueOrThrow({ where: { id: adjustment.id } }), bill, ledger };
  });
}

/**
 * Take a write-off off the patient's bills, oldest first, inside the caller's transaction.
 * Each bill's share is kept as an approved "write-off" adjustment, so anything that works a
 * bill's due out again (net - paid - approved adjustments) still counts it. A bill the
 * write-off closes becomes "written-off". Returns how much was applied.
 */
export async function applyWriteOffToBills(
  tx: Tx,
  input: { ledgerId: number; patientId: number; amount: number; writeOffNumber: string; reason: string; userId: number }
) {
  const bills = await tx.bill.findMany({
    where: { ledgerId: input.ledgerId, dueAmount: { gt: 0 } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  let remaining = roundCurrency(input.amount);
  for (const bill of bills) {
    if (remaining <= 0) break;
    const share = roundCurrency(Math.min(remaining, Number(bill.dueAmount)));
    if (share <= 0) continue;
    const due = roundCurrency(Number(bill.dueAmount) - share);
    await tx.billAdjustment.create({
      data: {
        adjustmentNumber: `${input.writeOffNumber}-B${bill.id}`,
        billId: bill.id,
        ledgerId: input.ledgerId,
        patientId: input.patientId,
        adjustmentType: "write-off",
        adjustmentAmount: share,
        adjustmentReason: input.reason,
        status: "approved",
        requestedBy: input.userId,
        approvedBy: input.userId,
        approvedAt: new Date(),
        implementedAt: new Date(),
      },
    });
    await tx.bill.update({
      where: { id: bill.id },
      data: { dueAmount: due, billStatus: billStatusFromDue(Number(bill.netAmount), due, true) },
    });
    remaining = roundCurrency(remaining - share);
  }
  return roundCurrency(input.amount - remaining);
}
