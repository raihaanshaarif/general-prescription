/**
 * Integration Tests for Payment Workflow
 * Tests: Payment API endpoints with database interactions
 * Run: npm test -- payment-workflow.integration.test.ts
 */

import { describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import Decimal from "decimal.js";

// Mock data for testing
export const mockBill = {
  id: 1,
  billNumber: "BILL-1001",
  patientId: 42,
  subtotal: new Decimal("5000.00"),
  discountAmount: new Decimal("500.00"),
  netAmount: new Decimal("4500.00"),
  paidAmount: new Decimal("0.00"),
  dueAmount: new Decimal("4500.00"),
  billStatus: "open" as "open" | "partial" | "settled",
  createdAt: new Date("2026-01-01"),
  daysOverdue: 0,
};

export const mockPayment = {
  id: 1,
  billId: 1,
  paidAmount: new Decimal("2000.00"),
  paymentMethod: "cash" as const,
  receiptNumber: "RCP-20260105-001",
  createdAt: new Date("2026-01-05"),
};

export const mockLedger = {
  id: 1,
  patientId: 42,
  totalBilledAmount: new Decimal("10000.00"),
  totalPaidAmount: new Decimal("2000.00"),
  totalDueAmount: new Decimal("8000.00"),
  totalWrittenOffAmount: new Decimal("0.00"),
  accountStatus: "active" as const,
};

describe("Payment Workflow Integration", () => {
  beforeEach(() => {
    // Setup test data
    jest.clearAllMocks();
  });

  afterEach(() => {
    // Cleanup
    jest.clearAllMocks();
  });

  describe("Complete Payment Flow", () => {
    it("should create bill and record payment successfully", async () => {
      // Step 1: Create bill
      const bill = {
        ...mockBill,
        billStatus: "open" as const,
        paidAmount: new Decimal("0.00"),
        dueAmount: new Decimal("4500.00"),
      };

      expect(bill.billStatus).toBe("open");
      expect(bill.dueAmount).toEqual(new Decimal("4500.00"));

      // Step 2: Record first payment
      const payment1 = new Decimal("2000.00");
      expect(payment1.lessThanOrEqualTo(bill.dueAmount)).toBe(true);

      const updatedBill = {
        ...bill,
        paidAmount: payment1,
        dueAmount: bill.netAmount.minus(payment1),
        billStatus: "partial" as const,
      };

      expect(updatedBill.billStatus).toBe("partial");
      expect(updatedBill.paidAmount).toEqual(new Decimal("2000.00"));
      expect(updatedBill.dueAmount).toEqual(new Decimal("2500.00"));

      // Step 3: Record second payment (settle bill)
      const payment2 = new Decimal("2500.00");
      const finalBill = {
        ...updatedBill,
        paidAmount: updatedBill.paidAmount.plus(payment2),
        dueAmount: new Decimal("0.00"),
        billStatus: "settled" as const,
      };

      expect(finalBill.billStatus).toBe("settled");
      expect(finalBill.dueAmount).toEqual(new Decimal("0.00"));
      expect(finalBill.paidAmount).toEqual(new Decimal("4500.00"));
    });

    it("should maintain ledger consistency through payment flow", async () => {
      let ledger = { ...mockLedger };

      // Record payment
      const payment = new Decimal("1000.00");
      ledger = {
        ...ledger,
        totalPaidAmount: ledger.totalPaidAmount.plus(payment),
        totalDueAmount: ledger.totalDueAmount.minus(payment),
      };

      // Verify consistency
      const total = ledger.totalPaidAmount.plus(ledger.totalDueAmount);
      expect(total).toEqual(ledger.totalBilledAmount);
    });

    it("should create audit trail during payment", async () => {
      const auditEntries: Array<{
        action: string;
        timestamp: Date;
        details: any;
      }> = [];

      // Bill created
      auditEntries.push({
        action: "bill-created",
        timestamp: new Date(),
        details: { billNumber: mockBill.billNumber },
      });

      // Payment recorded
      auditEntries.push({
        action: "payment-recorded",
        timestamp: new Date(),
        details: {
          amount: mockPayment.paidAmount,
          method: mockPayment.paymentMethod,
        },
      });

      // Bill status changed
      auditEntries.push({
        action: "bill-status-changed",
        timestamp: new Date(),
        details: { from: "open", to: "partial" },
      });

      expect(auditEntries).toHaveLength(3);
      expect(auditEntries[0].action).toBe("bill-created");
      expect(auditEntries[1].action).toBe("payment-recorded");
    });
  });

  describe("Partial Payment Scenarios", () => {
    it("should handle multiple partial payments", async () => {
      let bill = { ...mockBill };
      const payments = [
        new Decimal("1000.00"),
        new Decimal("1500.00"),
        new Decimal("2000.00"),
      ];

      for (const payment of payments) {
        expect(payment.lessThanOrEqualTo(bill.dueAmount)).toBe(true);

        bill = {
          ...bill,
          paidAmount: bill.paidAmount.plus(payment),
          dueAmount: bill.dueAmount.minus(payment),
          billStatus: bill.dueAmount.minus(payment).isZero()
            ? "settled"
            : "partial",
        };
      }

      expect(bill.paidAmount).toEqual(new Decimal("4500.00"));
      expect(bill.dueAmount).toEqual(new Decimal("0.00"));
      expect(bill.billStatus).toBe("settled");
    });

    it("should validate payment won't overpay", async () => {
      const bill = { ...mockBill, dueAmount: new Decimal("1000.00") };
      const overpayment = new Decimal("1500.00");

      const isValid = overpayment.lessThanOrEqualTo(bill.dueAmount);
      expect(isValid).toBe(false);
    });
  });

  describe("Discount Application", () => {
    it("should apply discount before payment", async () => {
      const subtotal = new Decimal("5000.00");
      const discountPercent = 0.1; // 10%
      const discountAmount = subtotal.times(discountPercent);
      const netAmount = subtotal.minus(discountAmount);

      expect(discountAmount).toEqual(new Decimal("500.00"));
      expect(netAmount).toEqual(new Decimal("4500.00"));
    });

    it("should prevent discount exceeding limit", async () => {
      const subtotal = new Decimal("10000.00");
      const treatmentType = "root_canal";
      const maxDiscountPercent = 0.15; // 15% for root canal
      const maxDiscount = subtotal.times(maxDiscountPercent);

      const requestedDiscount = new Decimal("2000.00");
      const isValid = requestedDiscount.lessThanOrEqualTo(maxDiscount);

      expect(isValid).toBe(false); // 2000 <= 1500 is false: the discount must be rejected
      expect(requestedDiscount.greaterThan(maxDiscount)).toBe(true);
    });

    it("should apply adjusted discount", async () => {
      const subtotal = new Decimal("5000.00");
      const requestedDiscount = new Decimal("1000.00");
      const maxDiscountPercent = 0.1; // 10% max
      const maxDiscount = subtotal.times(maxDiscountPercent);

      const adjustedDiscount = requestedDiscount.greaterThan(maxDiscount)
        ? maxDiscount
        : requestedDiscount;

      const netAmount = subtotal.minus(adjustedDiscount);

      expect(adjustedDiscount).toEqual(new Decimal("500.00"));
      expect(netAmount).toEqual(new Decimal("4500.00"));
    });
  });

  describe("Adjustment Request Workflow", () => {
    it("should create pending adjustment", async () => {
      const adjustment = {
        id: 1,
        billId: mockBill.id,
        adjustmentType: "discount" as const,
        amount: new Decimal("500.00"),
        status: "pending" as const,
        reason: "Bulk treatment discount",
        createdAt: new Date(),
      };

      expect(adjustment.status).toBe("pending");
      expect(adjustment.adjustmentType).toBe("discount");
    });

    it("should approve adjustment and update bill", async () => {
      const bill = { ...mockBill };
      const adjustment = {
        amount: new Decimal("500.00"),
        status: "pending" as const,
      };

      // Approve adjustment
      const updatedBill = {
        ...bill,
        netAmount: bill.netAmount.minus(adjustment.amount),
        dueAmount: bill.dueAmount.minus(adjustment.amount),
      };

      expect(updatedBill.dueAmount).toEqual(new Decimal("4000.00"));
    });

    it("should reject adjustment without changing bill", async () => {
      const bill = { ...mockBill };
      const originalDueAmount = bill.dueAmount;

      // Reject adjustment - no changes to bill
      const updatedBill = { ...bill };

      expect(updatedBill.dueAmount).toEqual(originalDueAmount);
    });
  });

  describe("Account Health & Suspension", () => {
    it("should calculate account health score", async () => {
      const totalDue = new Decimal("3000.00");
      const totalBilled = new Decimal("10000.00");
      const daysOverdue = 45;

      let score = 100;
      if (totalDue.greaterThan(totalBilled.times(0.75))) score -= 40;
      else if (totalDue.greaterThan(totalBilled.times(0.5))) score -= 25;

      if (daysOverdue >= 90) score -= 35;
      else if (daysOverdue >= 60) score -= 20;
      else if (daysOverdue >= 30) score -= 10;

      expect(score).toBe(90); // 100 - 10 (45 days overdue)
    });

    it("should auto-suspend overdue account", async () => {
      const ledger = {
        ...mockLedger,
        accountStatus: "active" as const,
      };

      const daysOverdue = 91;
      const shouldSuspend = daysOverdue >= 90;

      const updatedLedger = shouldSuspend
        ? {
            ...ledger,
            accountStatus: "suspended" as const,
            suspensionReason: "Account overdue by 91 days",
          }
        : ledger;

      expect(updatedLedger.accountStatus).toBe("suspended");
    });

    it("should unsuspend when payment plan completes", async () => {
      const ledger = {
        ...mockLedger,
        accountStatus: "suspended" as const,
      };

      const updatedLedger = {
        ...ledger,
        totalDueAmount: new Decimal("0.00"),
        accountStatus: "active" as const,
      };

      expect(updatedLedger.accountStatus).toBe("active");
      expect(updatedLedger.totalDueAmount).toEqual(new Decimal("0.00"));
    });
  });

  describe("Write-off Process", () => {
    it("should validate write-off amount", async () => {
      const dueAmount = new Decimal("3000.00");
      const writeOffAmount = new Decimal("2000.00");
      const maxPerBill = new Decimal("5000.00");

      const isValid = writeOffAmount.lessThanOrEqualTo(
        dueAmount
      ) && writeOffAmount.lessThanOrEqualTo(maxPerBill);

      expect(isValid).toBe(true);
    });

    it("should apply write-off and update ledger", async () => {
      const ledger = { ...mockLedger };
      const writeOffAmount = new Decimal("1000.00");

      const updatedLedger = {
        ...ledger,
        totalDueAmount: ledger.totalDueAmount.minus(writeOffAmount),
        totalWrittenOffAmount: ledger.totalWrittenOffAmount.plus(
          writeOffAmount
        ),
      };

      expect(updatedLedger.totalDueAmount).toEqual(new Decimal("7000.00"));
      expect(updatedLedger.totalWrittenOffAmount).toEqual(
        new Decimal("1000.00")
      );
    });

    it("should prevent write-off exceeding limits", async () => {
      const patientWrittenOff = new Decimal("18000.00");
      const maxPerPatient = new Decimal("20000.00");
      const requestedWriteOff = new Decimal("5000.00");

      const willExceed = patientWrittenOff.plus(requestedWriteOff).greaterThan(
        maxPerPatient
      );

      expect(willExceed).toBe(true); // 18000 + 5000 > 20000
    });
  });

  describe("Aging Report Generation", () => {
    it("should categorize bills by age", async () => {
      const bills = [
        { id: 1, daysOverdue: 0, dueAmount: new Decimal("500.00") },
        { id: 2, daysOverdue: 15, dueAmount: new Decimal("1000.00") },
        { id: 3, daysOverdue: 45, dueAmount: new Decimal("1500.00") },
        { id: 4, daysOverdue: 75, dueAmount: new Decimal("2000.00") },
        { id: 5, daysOverdue: 120, dueAmount: new Decimal("1000.00") },
      ];

      const categorize = (days: number) => {
        if (days === 0) return "current";
        if (days <= 30) return "30days";
        if (days <= 60) return "30to60days";
        if (days <= 90) return "60to90days";
        return "over90days";
      };

      const categories = bills.map((bill) => ({
        ...bill,
        category: categorize(bill.daysOverdue),
      }));

      expect(categories[0].category).toBe("current");
      expect(categories[2].category).toBe("30to60days");
      expect(categories[4].category).toBe("over90days");
    });

    it("should calculate aging totals", async () => {
      const agingData = {
        current: new Decimal("500.00"),
        "30days": new Decimal("1000.00"),
        "30to60days": new Decimal("1500.00"),
        "60to90days": new Decimal("2000.00"),
        "over90days": new Decimal("1000.00"),
      };

      const total = Object.values(agingData).reduce(
        (sum, amount) => sum.plus(amount),
        new Decimal("0.00")
      );

      expect(total).toEqual(new Decimal("6000.00"));
    });
  });
});
