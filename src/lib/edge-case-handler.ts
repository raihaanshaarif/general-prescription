/**
 * Edge Case Handlers for Payment System
 * Handles: concurrent payments, duplicate detection, state conflicts, consistency
 */

import { prisma } from "@/lib/db";
import Decimal from "decimal.js";
import {
  ConflictError,
  ValidationError,
  DatabaseError,
  withLock,
} from "@/lib/error-handler";

/**
 * Prevent concurrent payments on same bill
 */
export async function checkConcurrentPayment(billId: number): Promise<{
  hasConflict: boolean;
  lastPayment?: { timestamp: Date; amount: Decimal };
}> {
  const recentPayment = await prisma.paymentTransaction.findFirst({
    where: {
      billId,
      createdAt: {
        gte: new Date(Date.now() - 60000), // Within last 60 seconds
      },
    },
    select: { createdAt: true, amount: true },
    orderBy: { createdAt: "desc" },
  });

  if (recentPayment) {
    return {
      hasConflict: true,
      lastPayment: {
        timestamp: recentPayment.createdAt,
        amount: new Decimal(recentPayment.amount),
      },
    };
  }

  return { hasConflict: false };
}

/**
 * Detect duplicate payment attempts (idempotency)
 */
export async function checkDuplicatePayment(
  billId: number,
  amount: Decimal,
  paymentMethod: string,
  transactionRef?: string
): Promise<{
  isDuplicate: boolean;
  existingPayment?: { id: number; receiptNumber: string; timestamp: Date };
}> {
  const timeWindow = 300000; // 5 minute window for potential duplicates

  const duplicatePayment = await prisma.paymentTransaction.findFirst({
    where: {
      billId,
      amount: amount.toNumber(),
      paymentMethod,
      createdAt: {
        gte: new Date(Date.now() - timeWindow),
      },
    },
    select: { id: true, receiptNumber: true, createdAt: true },
  });

  if (duplicatePayment) {
    return {
      isDuplicate: true,
      existingPayment: {
        id: duplicatePayment.id,
        receiptNumber: duplicatePayment.receiptNumber,
        timestamp: duplicatePayment.createdAt,
      },
    };
  }

  return { isDuplicate: false };
}

/**
 * Validate bill state before payment
 */
export async function validateBillForPayment(billId: number): Promise<{
  valid: boolean;
  error?: string;
  billData?: {
    status: string;
    dueAmount: Decimal;
    billNumber: string;
  };
}> {
  const bill = await prisma.bill.findUnique({
    where: { id: billId },
    select: { billStatus: true, dueAmount: true, billNumber: true },
  });

  if (!bill) {
    return { valid: false, error: "Bill not found" };
  }

  const dueAmountDecimal = new Decimal(bill.dueAmount);

  if (bill.billStatus === "settled") {
    return {
      valid: false,
      error: "Cannot pay on settled bill",
      billData: {
        status: bill.billStatus,
        dueAmount: dueAmountDecimal,
        billNumber: bill.billNumber,
      },
    };
  }

  if (bill.billStatus === "written-off") {
    return {
      valid: false,
      error: "Cannot pay on written-off bill",
      billData: {
        status: bill.billStatus,
        dueAmount: dueAmountDecimal,
        billNumber: bill.billNumber,
      },
    };
  }

  if (dueAmountDecimal.lessThanOrEqualTo(0)) {
    return {
      valid: false,
      error: "Bill has no outstanding balance",
      billData: {
        status: bill.billStatus,
        dueAmount: dueAmountDecimal,
        billNumber: bill.billNumber,
      },
    };
  }

  return {
    valid: true,
    billData: {
      status: bill.billStatus,
      dueAmount: dueAmountDecimal,
      billNumber: bill.billNumber,
    },
  };
}

/**
 * Validate payment amount
 */
export function validatePaymentAmount(
  paymentAmount: Decimal | number,
  dueAmount: Decimal | number
): { valid: boolean; error?: string } {
  const payment = new Decimal(paymentAmount);
  const due = new Decimal(dueAmount);

  if (payment.isNegative()) {
    return { valid: false, error: "Payment amount cannot be negative" };
  }

  if (payment.isZero()) {
    return { valid: false, error: "Payment amount must be greater than 0" };
  }

  if (payment.greaterThan(due)) {
    return {
      valid: false,
      error: `Payment amount (${payment}) exceeds due amount (${due})`,
    };
  }

  return { valid: true };
}

/**
 * Check for pending adjustments that conflict with payment
 */
export async function checkConflictingAdjustments(billId: number): Promise<{
  hasConflicts: boolean;
  pendingAdjustments?: Array<{
    id: number;
    adjustmentType: string;
    adjustmentAmount: Decimal;
  }>;
}> {
  const adjustments = await prisma.billAdjustment.findMany({
    where: {
      billId,
      status: "pending",
    },
    select: { id: true, adjustmentType: true, adjustmentAmount: true },
  });

  if (adjustments.length > 0) {
    return {
      hasConflicts: true,
      pendingAdjustments: adjustments.map(adj => ({
        id: adj.id,
        adjustmentType: adj.adjustmentType,
        adjustmentAmount: new Decimal(adj.adjustmentAmount),
      })),
    };
  }

  return { hasConflicts: false };
}

/**
 * Account suspension check
 */
export async function checkAccountSuspension(patientId: number): Promise<{
  isSuspended: boolean;
  reason?: string;
  suspendedUntil?: Date;
}> {
  const ledger = await prisma.patientLedger.findUnique({
    where: { patientId },
    select: { accountStatus: true, suspensionReason: true, suspendedUntil: true },
  });

  if (!ledger) {
    return { isSuspended: false };
  }

  if (ledger.accountStatus === "suspended") {
    return {
      isSuspended: true,
      reason: ledger.suspensionReason || "Account suspended",
      suspendedUntil: ledger.suspendedUntil || undefined,
    };
  }

  return { isSuspended: false };
}

/**
 * Ledger consistency check
 */
export async function validateLedgerConsistency(
  ledgerId: number
): Promise<{
  isConsistent: boolean;
  errors: string[];
  summary?: {
    calculatedTotalBilled: Decimal;
    recordedTotalBilled: Decimal;
    calculatedTotalPaid: Decimal;
    recordedTotalPaid: Decimal;
    calculatedTotalDue: Decimal;
    recordedTotalDue: Decimal;
  };
}> {
  const errors: string[] = [];

  const ledger = await prisma.patientLedger.findUnique({
    where: { id: ledgerId },
    include: {
      bills: {
        select: {
          netAmount: true,
          paidAmount: true,
          dueAmount: true,
          billStatus: true,
        },
      },
    },
  });

  if (!ledger) {
    return { isConsistent: false, errors: ["Ledger not found"] };
  }

  // Calculate totals from bills
  let calcTotalBilled = new Decimal(0);
  let calcTotalPaid = new Decimal(0);
  let calcTotalDue = new Decimal(0);

  for (const bill of ledger.bills) {
    calcTotalBilled = calcTotalBilled.plus(bill.netAmount);
    calcTotalPaid = calcTotalPaid.plus(bill.paidAmount);
    calcTotalDue = calcTotalDue.plus(bill.dueAmount);
  }

  // Compare with recorded values
  if (
    !calcTotalBilled.equals(ledger.totalBilledAmount)
  ) {
    errors.push(
      `Total billed mismatch: calculated ${calcTotalBilled}, recorded ${ledger.totalBilledAmount}`
    );
  }

  if (
    !calcTotalPaid.equals(ledger.totalPaidAmount)
  ) {
    errors.push(
      `Total paid mismatch: calculated ${calcTotalPaid}, recorded ${ledger.totalPaidAmount}`
    );
  }

  if (
    !calcTotalDue.equals(ledger.totalDueAmount)
  ) {
    errors.push(
      `Total due mismatch: calculated ${calcTotalDue}, recorded ${ledger.totalDueAmount}`
    );
  }

  // Verify paid + due = billed
  const calculatedTotal = calcTotalPaid.plus(calcTotalDue);
  if (!calculatedTotal.equals(calcTotalBilled)) {
    errors.push(
      `Amount balance error: paid (${calcTotalPaid}) + due (${calcTotalDue}) != billed (${calcTotalBilled})`
    );
  }

  return {
    isConsistent: errors.length === 0,
    errors,
    summary: {
      calculatedTotalBilled: calcTotalBilled,
      recordedTotalBilled: new Decimal(ledger.totalBilledAmount),
      calculatedTotalPaid: calcTotalPaid,
      recordedTotalPaid: new Decimal(ledger.totalPaidAmount),
      calculatedTotalDue: calcTotalDue,
      recordedTotalDue: new Decimal(ledger.totalDueAmount),
    },
  };
}

/**
 * Safe payment processing with all validations
 */
export async function safeProcessPayment(
  billId: number,
  paymentAmount: Decimal | number,
  paymentMethod: string,
  options?: {
    transactionRef?: string;
    performedBy?: number;
    notes?: string;
  }
) {
  // Use lock to prevent concurrent payments on same bill
  return withLock(`payment:${billId}`, async () => {
    // Check for concurrent payment
    const concurrent = await checkConcurrentPayment(billId);
    if (concurrent.hasConflict) {
      throw new ConflictError(
        "Another payment is being processed for this bill",
        {
          lastPayment: concurrent.lastPayment,
        }
      );
    }

    // Check for duplicate payment
    const duplicate = await checkDuplicatePayment(
      billId,
      new Decimal(paymentAmount),
      paymentMethod,
      options?.transactionRef
    );
    if (duplicate.isDuplicate) {
      throw new ConflictError("Duplicate payment detected", {
        existingPayment: duplicate.existingPayment,
      });
    }

    // Validate bill state
    const billValidation = await validateBillForPayment(billId);
    if (!billValidation.valid) {
      throw new ValidationError(billValidation.error || "Invalid bill state", {
        billData: billValidation.billData,
      });
    }

    // Validate payment amount
    const amountValidation = validatePaymentAmount(
      paymentAmount,
      billValidation.billData!.dueAmount
    );
    if (!amountValidation.valid) {
      throw new ValidationError(amountValidation.error || "Invalid payment amount");
    }

    // Check for conflicting adjustments
    const conflicts = await checkConflictingAdjustments(billId);
    if (conflicts.hasConflicts) {
      console.warn(
        `Warning: Payment on bill ${billId} with pending adjustments`,
        conflicts.pendingAdjustments
      );
    }

    return {
      validated: true,
      billData: billValidation.billData,
      readyForPayment: true,
    };
  });
}

/**
 * Audit trail completeness check
 */
export async function validateAuditTrailForBill(billId: number): Promise<{
  isComplete: boolean;
  issues: string[];
  summary?: {
    totalActions: number;
    actionTypes: Record<string, number>;
    dateRange: { first: Date; last: Date };
  };
}> {
  const auditEntries = await prisma.ledgerAudit.findMany({
    where: {
      relatedBillId: billId,
    },
    orderBy: { createdAt: "asc" },
  });

  const issues: string[] = [];

  if (auditEntries.length === 0) {
    issues.push("No audit entries found for bill");
  }

  // Should have creation entry
  const hasCreation = auditEntries.some((a) => a.action === "bill-created");
  if (!hasCreation) {
    issues.push("Missing bill creation audit entry");
  }

  // Track action types
  const actionTypes: Record<string, number> = {};
  for (const entry of auditEntries) {
    actionTypes[entry.action] = (actionTypes[entry.action] || 0) + 1;
  }

  // Every payment should have audit entry
  const payments = await prisma.paymentTransaction.count({
    where: { billId },
  });
  const paymentAudits = auditEntries.filter(
    (a) => a.action === "payment-recorded"
  ).length;
  if (payments !== paymentAudits) {
    issues.push(
      `Payment audit mismatch: ${payments} payments but ${paymentAudits} audit entries`
    );
  }

  const summary =
    auditEntries.length > 0
      ? {
          totalActions: auditEntries.length,
          actionTypes,
          dateRange: {
            first: auditEntries[0].createdAt,
            last: auditEntries[auditEntries.length - 1].createdAt,
          },
        }
      : undefined;

  return {
    isComplete: issues.length === 0,
    issues,
    summary,
  };
}
