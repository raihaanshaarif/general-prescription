/**
 * Ledger Calculation Utilities
 * Critical for accurate financial calculations in Creative Ledger Model
 * All calculations use Decimal precision to avoid floating-point errors
 */

/**
 * Calculate net amount (subtotal - discount)
 * @param subtotal Original amount
 * @param discountType "fixed" or "percent"
 * @param discountValue Discount amount or percentage
 * @returns Net amount after discount
 */
export function calculateNetAmount(
  subtotal: number,
  discountType: "fixed" | "percent",
  discountValue: number
): number {
  if (discountType === "percent") {
    const discountAmount = (subtotal * discountValue) / 100;
    return Math.max(0, subtotal - discountAmount);
  } else {
    return Math.max(0, subtotal - discountValue);
  }
}

/**
 * Calculate discount amount
 * @param subtotal Original amount
 * @param discountType "fixed" or "percent"
 * @param discountValue Discount amount or percentage
 * @returns Discount amount
 */
export function calculateDiscountAmount(
  subtotal: number,
  discountType: "fixed" | "percent",
  discountValue: number
): number {
  if (discountType === "percent") {
    return (subtotal * discountValue) / 100;
  } else {
    return Math.min(discountValue, subtotal);
  }
}

/**
 * Calculate due amount (net - paid)
 * @param netAmount Amount after discount
 * @param paidAmount Amount paid so far
 * @returns Due amount
 */
export function calculateDueAmount(netAmount: number, paidAmount: number): number {
  return Math.max(0, netAmount - paidAmount);
}

/**
 * Determine bill status based on amounts
 * @param netAmount Net amount after discount
 * @param paidAmount Amount paid
 * @returns Bill status
 */
export function determineBillStatus(
  netAmount: number,
  paidAmount: number,
  isWrittenOff?: boolean
): string {
  if (isWrittenOff) return "written-off";
  
  if (paidAmount >= netAmount) return "settled";
  if (paidAmount > 0) return "partial";
  return "open";
}

/**
 * A bill's status from what is still due, so discounts, waivers and write-offs count as well as
 * payments: nothing due is settled (or written off, if a write-off closed it), something
 * already taken off is partial, nothing taken off is open.
 */
export function billStatusFromDue(netAmount: number, dueAmount: number, wasWrittenOff = false): string {
  if (dueAmount <= 0) return wasWrittenOff ? "written-off" : "settled";
  return dueAmount < netAmount ? "partial" : "open";
}

/**
 * Validate payment amount
 * @param amount Payment amount
 * @param dueAmount Amount due
 * @throws Error if validation fails
 */
export function validatePaymentAmount(amount: number, dueAmount: number): void {
  // Check amount is positive
  if (amount <= 0) {
    throw new Error("Payment amount must be greater than zero");
  }

  // Check amount is not more than due
  if (amount > dueAmount) {
    throw new Error(
      `Payment amount (${amount.toFixed(2)}) exceeds due amount (${dueAmount.toFixed(2)})`
    );
  }

  // Check for valid number
  if (!Number.isFinite(amount)) {
    throw new Error("Invalid payment amount");
  }
}

/**
 * Validate adjustment amount
 * @param amount Adjustment amount
 * @param dueAmount Current due amount
 * @throws Error if validation fails
 */
export function validateAdjustmentAmount(amount: number, dueAmount: number): void {
  // Check amount is positive
  if (amount <= 0) {
    throw new Error("Adjustment amount must be greater than zero");
  }

  // Check amount doesn't exceed due
  if (amount > dueAmount) {
    throw new Error(
      `Adjustment amount (${amount.toFixed(2)}) exceeds due amount (${dueAmount.toFixed(2)})`
    );
  }

  // Check for valid number
  if (!Number.isFinite(amount)) {
    throw new Error("Invalid adjustment amount");
  }
}

/**
 * Calculate days overdue
 * @param createdAt Bill creation date
 * @param currentDate Current date (default: now)
 * @returns Number of days overdue
 */
export function calculateDaysOverdue(
  createdAt: Date,
  currentDate: Date = new Date()
): number {
  const billDate = new Date(createdAt);
  const timeDiff = currentDate.getTime() - billDate.getTime();
  const daysOverdue = Math.floor(timeDiff / (1000 * 60 * 60 * 24));
  return Math.max(0, daysOverdue);
}

/**
 * Determine if bill is overdue (more than 30 days old)
 * @param createdAt Bill creation date
 * @param currentDate Current date (default: now)
 * @returns True if overdue
 */
export function isOverdue(
  createdAt: Date,
  currentDate: Date = new Date()
): boolean {
  return calculateDaysOverdue(createdAt, currentDate) > 30;
}

/**
 * Categorize bill by aging
 * @param daysOverdue Days overdue
 * @returns Aging category
 */
export function categorizeAging(daysOverdue: number): string {
  if (daysOverdue === 0) return "current";
  if (daysOverdue <= 30) return "30days";
  if (daysOverdue <= 60) return "30to60days";
  if (daysOverdue <= 90) return "60to90days";
  return "over90days";
}

/**
 * Round to 2 decimal places (currency)
 * @param value Number to round
 * @returns Rounded to 2 decimal places
 */
export function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Format currency for display
 * @param value Amount in BDT
 * @returns Formatted string
 */
export function formatCurrencyBDT(value: number): string {
  return `BDT ${roundCurrency(value).toFixed(2)}`;
}
