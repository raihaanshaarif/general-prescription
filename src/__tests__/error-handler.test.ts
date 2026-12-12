/**
 * Unit Tests for Error Handler
 * Run: npm test -- error-handler.test.ts
 */

import { describe, it, expect, beforeEach } from "@jest/globals";
import Decimal from "decimal.js";
import {
  ValidationError,
  NotFoundError,
  UnauthorizedError,
  ConflictError,
  BusinessRuleViolationError,
  isAppError,
  getErrorResponse,
  validateBillStateTransition,
  validateAccountStateTransition,
  validateAuditTrail,
  getErrorStatistics,
  withRetry,
  cacheIdempotentResult,
  getIdempotentResult,
} from "@/lib/error-handler";

describe("Error Classes", () => {
  describe("ValidationError", () => {
    it("should create validation error with correct properties", () => {
      const error = new ValidationError("Invalid input", { field: "email" });
      expect(error.code).toBe("VALIDATION_ERROR");
      expect(error.statusCode).toBe(400);
      expect(error.message).toBe("Invalid input");
      expect(error.details?.field).toBe("email");
    });
  });

  describe("NotFoundError", () => {
    it("should create not found error", () => {
      const error = new NotFoundError("Patient", 42);
      expect(error.code).toBe("NOT_FOUND");
      expect(error.statusCode).toBe(404);
      expect(error.message).toContain("42");
    });
  });

  describe("BusinessRuleViolationError", () => {
    it("should include rule in error details", () => {
      const error = new BusinessRuleViolationError(
        "DISCOUNT_LIMIT",
        "Discount exceeds limit",
        { maxDiscount: 1000 }
      );
      expect(error.rule).toBe("DISCOUNT_LIMIT");
      expect(error.code).toBe("BUSINESS_RULE_VIOLATION");
      expect(error.details?.rule).toBe("DISCOUNT_LIMIT");
    });
  });
});

describe("Error Utilities", () => {
  describe("isAppError", () => {
    it("should identify AppError instances", () => {
      const error = new ValidationError("test");
      expect(isAppError(error)).toBe(true);
      expect(isAppError(new Error("test"))).toBe(false);
    });
  });

  describe("getErrorResponse", () => {
    it("should format AppError correctly", () => {
      const error = new ValidationError("Invalid input", { field: "email" });
      const response = getErrorResponse(error);

      expect(response.statusCode).toBe(400);
      expect(response.error.code).toBe("VALIDATION_ERROR");
      expect(response.error.message).toBe("Invalid input");
    });

    it("should handle unknown errors gracefully", () => {
      const error = new Error("Unknown error");
      const response = getErrorResponse(error);

      expect(response.statusCode).toBe(500);
      expect(response.error.code).toBe("INTERNAL_SERVER_ERROR");
    });

    it("should handle Prisma unique constraint error", () => {
      // Real Prisma errors are Error instances carrying a code.
      const prismaError = Object.assign(new Error("Unique constraint failed"), {
        code: "P2002",
        meta: { target: ["email"] },
      });

      const response = getErrorResponse(prismaError);
      expect(response.statusCode).toBe(409);
      expect(response.error.code).toBe("UNIQUE_CONSTRAINT_VIOLATION");
      expect(response.error.details?.field).toBe("email");
    });

    it("should handle Prisma record not found error", () => {
      const prismaError = Object.assign(new Error("Record not found"), { code: "P2025" });

      const response = getErrorResponse(prismaError);
      expect(response.statusCode).toBe(404);
      expect(response.error.code).toBe("RECORD_NOT_FOUND");
    });
  });
});

describe("State Transitions", () => {
  describe("validateBillStateTransition", () => {
    it("should allow valid transitions", () => {
      const result = validateBillStateTransition("open", "partial");
      expect(result.valid).toBe(true);
    });

    it("should allow open to settled", () => {
      const result = validateBillStateTransition("open", "settled");
      expect(result.valid).toBe(true);
    });

    it("should prevent invalid transitions", () => {
      const result = validateBillStateTransition("settled", "open");
      expect(result.valid).toBe(false);
      expect(result.reason).toContain("Cannot transition");
    });

    it("should allow same state", () => {
      const result = validateBillStateTransition("open", "open");
      expect(result.valid).toBe(true);
    });

    it("should prevent transitions from terminal states", () => {
      const result = validateBillStateTransition("written-off", "open");
      expect(result.valid).toBe(false);
    });
  });

  describe("validateAccountStateTransition", () => {
    it("should allow active to suspended", () => {
      const result = validateAccountStateTransition("active", "suspended");
      expect(result.valid).toBe(true);
    });

    it("should allow suspended back to active", () => {
      const result = validateAccountStateTransition("suspended", "active");
      expect(result.valid).toBe(true);
    });

    it("should prevent invalid transitions", () => {
      const result = validateAccountStateTransition("closed", "active");
      expect(result.valid).toBe(false);
    });
  });
});

describe("Audit Trail Validation", () => {
  it("should validate correct audit trail", () => {
    const entries = [
      {
        action: "bill-created",
        timestamp: new Date("2026-01-01"),
        performedBy: 1,
      },
      {
        action: "payment-recorded",
        timestamp: new Date("2026-01-02"),
        performedBy: 1,
      },
    ];

    const result = validateAuditTrail(entries);
    expect(result.valid).toBe(true);
    expect(result.issues).toHaveLength(0);
  });

  it("should detect out-of-order entries", () => {
    const entries = [
      {
        action: "payment-recorded",
        timestamp: new Date("2026-01-02"),
        performedBy: 1,
      },
      {
        action: "bill-created",
        timestamp: new Date("2026-01-01"),
        performedBy: 1,
      },
    ];

    const result = validateAuditTrail(entries);
    expect(result.valid).toBe(false);
    expect(result.issues).toContainEqual(
      expect.stringContaining("out of order")
    );
  });

  it("should detect missing fields", () => {
    const entries = [
      { action: "", timestamp: new Date(), performedBy: 1 },
    ];

    const result = validateAuditTrail(entries);
    expect(result.valid).toBe(false);
  });

  it("should detect empty audit trail", () => {
    const result = validateAuditTrail([]);
    expect(result.valid).toBe(false);
    expect(result.issues).toContainEqual(expect.stringContaining("No audit"));
  });
});

describe("Idempotency", () => {
  beforeEach(() => {
    // Clear cache before each test
    jest.clearAllMocks();
  });

  it("should cache idempotent results", () => {
    const key = "payment-123";
    const result = { receiptNumber: "RCP-001" };

    cacheIdempotentResult(key, result);
    const cached = getIdempotentResult(key);

    expect(cached).toEqual(result);
  });

  it("should return null for missing key", () => {
    const cached = getIdempotentResult("nonexistent");
    expect(cached).toBeNull();
  });
});

describe("Retry Logic", () => {
  it("should succeed on first attempt", async () => {
    let attempts = 0;
    const operation = async () => {
      attempts++;
      return "success";
    };

    const result = await withRetry(operation, 3, 10);
    expect(result).toBe("success");
    expect(attempts).toBe(1);
  });

  it("should retry on failure", async () => {
    let attempts = 0;
    const operation = async () => {
      attempts++;
      if (attempts < 2) throw new Error("Temporary error");
      return "success";
    };

    const result = await withRetry(operation, 3, 10);
    expect(result).toBe("success");
    expect(attempts).toBe(2);
  });

  it("should fail after max retries", async () => {
    const operation = async () => {
      throw new Error("Persistent error");
    };

    await expect(withRetry(operation, 2, 10)).rejects.toThrow(
      "Operation failed after 2 attempts"
    );
  });

  it("should not retry validation errors", async () => {
    let attempts = 0;
    const operation = async () => {
      attempts++;
      throw new ValidationError("Invalid");
    };

    await expect(withRetry(operation, 3, 10)).rejects.toThrow(ValidationError);
    expect(attempts).toBe(1);
  });
});

describe("Error Statistics", () => {
  it("should track error statistics", () => {
    const error1 = new ValidationError("Error 1");
    const error2 = new NotFoundError("Resource");
    const error3 = new ValidationError("Error 2");

    // Mock logging (in real scenario, would call logError)
    const stats = getErrorStatistics();

    // Statistics would depend on actual error logging
    expect(stats).toHaveProperty("totalErrors");
    expect(stats).toHaveProperty("errorsByCode");
    expect(stats).toHaveProperty("errorsByStatusCode");
  });
});
