# Phase 6 & 7: Quick Reference Guide

## Error Handling Quick Start

### 1. Import Errors

```typescript
import {
  ValidationError,
  NotFoundError,
  UnauthorizedError,
  ForbiddenError,
  ConflictError,
  DatabaseError,
  TransactionError,
  BusinessRuleViolationError,
  RateLimitError,
  getErrorResponse,
  logError,
} from "@/lib/error-handler";
```

### 2. Throw Errors in API Routes

```typescript
export async function POST(req, { params }) {
  try {
    // Validation
    if (!params.id) {
      throw new ValidationError("ID is required", { param: "id" });
    }

    // Check authorization
    const session = await auth();
    if (!session?.user) {
      throw new UnauthorizedError("Must be logged in");
    }

    // Check permissions
    if (!session.user.isAdmin) {
      throw new ForbiddenError("Admin access required");
    }

    // Business logic
    const result = await processPayment(...);

    return NextResponse.json(result);
  } catch (error) {
    // Convert to response format
    const { error: errBody, statusCode } = getErrorResponse(error);
    return NextResponse.json(errBody, { status: statusCode });
  }
}
```

### 3. Handle Business Rule Violations

```typescript
import { validateDiscountLimit } from "@/lib/business-rules"; // if exists

// Check discount
const discount = validateDiscountLimit("root_canal", 1000, 5000);
if (!discount.valid) {
  throw new BusinessRuleViolationError(
    "DISCOUNT_LIMIT",
    "Discount exceeds policy",
    {
      requested: 1000,
      maxAllowed: 750,
    }
  );
}
```

## Edge Case Quick Reference

### 1. Prevent Concurrent Operations

```typescript
import { safeProcessPayment } from "@/lib/edge-case-handler";

const payment = await safeProcessPayment(
  billId,
  amount,
  "cash",
  { performedBy: userId }
);
```

### 2. Check Account Status

```typescript
import {
  checkAccountSuspension,
  validateBillForPayment,
} from "@/lib/edge-case-handler";

// Check suspension
const suspended = await checkAccountSuspension(patientId);
if (suspended.isSuspended) {
  throw new ConflictError(suspended.reason);
}

// Check bill validity
const billValid = await validateBillForPayment(billId);
if (!billValid.valid) {
  throw new ValidationError(billValid.error);
}
```

### 3. Verify Ledger Consistency

```typescript
import { validateLedgerConsistency } from "@/lib/edge-case-handler";

const consistency = await validateLedgerConsistency(ledgerId);
if (!consistency.isConsistent) {
  console.error("Ledger issues:", consistency.errors);
  // Alert ops team
}
```

## Testing Quick Start

### 1. Run Tests

```bash
# All tests
npm test

# Specific file
npm test -- error-handler.test.ts

# Watch mode
npm test -- --watch

# With coverage
npm test -- --coverage
```

### 2. Write New Tests

```typescript
import { describe, it, expect } from "@jest/globals";

describe("MyFeature", () => {
  it("should do something", () => {
    const result = myFunction();
    expect(result).toBe(expected);
  });

  it("should handle errors", () => {
    expect(() => myFunction(invalid)).toThrow(ValidationError);
  });
});
```

### 3. Test Error Handling

```typescript
import { ValidationError } from "@/lib/error-handler";

describe("Payment Validation", () => {
  it("should reject negative amount", () => {
    const error = new ValidationError("Invalid amount");
    expect(error.statusCode).toBe(400);
  });

  it("should reject missing fields", () => {
    expect(() => {
      validatePayment({});
    }).toThrow(ValidationError);
  });
});
```

## Error Response Examples

### Validation Error
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid input",
    "details": { "field": "amount", "value": -100 }
  },
  "statusCode": 400
}
```

### Not Found
```json
{
  "error": {
    "code": "NOT_FOUND",
    "message": "Patient with ID 42 not found"
  },
  "statusCode": 404
}
```

### Business Rule Violation
```json
{
  "error": {
    "code": "BUSINESS_RULE_VIOLATION",
    "message": "Discount exceeds policy",
    "details": {
      "rule": "DISCOUNT_LIMIT",
      "requested": 1000,
      "maxAllowed": 750
    }
  },
  "statusCode": 422
}
```

### Concurrent Conflict
```json
{
  "error": {
    "code": "CONFLICT",
    "message": "Another payment is being processed for this bill",
    "details": {
      "lastPayment": {
        "timestamp": "2026-01-05T10:30:00Z",
        "amount": 2000
      }
    }
  },
  "statusCode": 409
}
```

## State Transition Rules

### Bill Statuses
```
open ───→ partial ───→ settled ✓
  └─────────────────┘
  └──→ written-off ✓

settled ✗ FINAL
written-off ✗ FINAL
```

### Account Statuses
```
active ←──→ suspended ✓
  └──→ closed ✓

closed ✗ FINAL
```

## Payment Validation Checklist

Before recording payment:
- [ ] Bill exists
- [ ] Bill is not settled/written-off
- [ ] Bill has outstanding due amount
- [ ] Payment amount > 0
- [ ] Payment amount ≤ due amount
- [ ] No concurrent payment in progress
- [ ] No duplicate payment in last 5 minutes
- [ ] Patient account is not suspended
- [ ] No pending conflicting adjustments
- [ ] Ledger consistency OK

## Audit Trail Requirements

Every financial transaction must have:
- ✅ Unique action identifier
- ✅ Timestamp (UTC)
- ✅ User ID (performedBy)
- ✅ Amount (if applicable)
- ✅ Previous balance
- ✅ New balance
- ✅ Reason/details

**Verify with:**
```typescript
import { validateAuditTrailForBill } from "@/lib/edge-case-handler";

const auditValidation = await validateAuditTrailForBill(billId);
if (!auditValidation.isComplete) {
  console.error("Audit issues:", auditValidation.issues);
}
```

## Common Error Handling Patterns

### Pattern 1: Validate Input
```typescript
if (!amount) throw new ValidationError("Amount required");
if (amount < 0) throw new ValidationError("Amount must be positive");
if (amount > bill.dueAmount) {
  throw new ValidationError("Amount exceeds due", {
    requested: amount,
    due: bill.dueAmount,
  });
}
```

### Pattern 2: Check Authorization
```typescript
if (!session?.user) throw new UnauthorizedError();
if (!isAdmin(session.user)) throw new ForbiddenError("Admin required");
```

### Pattern 3: Check Business State
```typescript
if (bill.billStatus === "settled") {
  throw new ConflictError("Bill already paid");
}
if (account.accountStatus === "suspended") {
  throw new ConflictError("Account suspended");
}
```

### Pattern 4: Safe Database Operations
```typescript
try {
  const result = await prisma.bill.update({...});
  return result;
} catch (error) {
  if (error.code === "P2002") {
    throw new ConflictError("Bill already exists");
  }
  if (error.code === "P2025") {
    throw new NotFoundError("Bill");
  }
  throw new DatabaseError("Update failed");
}
```

## Deployment Checklist

### Pre-Deployment
- [ ] All tests passing (`npm test`)
- [ ] Coverage > 80% (`npm test -- --coverage`)
- [ ] No lint errors (`npm run lint`)
- [ ] Types compile (`npm run build`)
- [ ] Error handling tested
- [ ] Edge cases covered
- [ ] Documentation updated

### Staging Testing
- [ ] Happy path: complete payment flow ✓
- [ ] Error path: invalid input ✓
- [ ] Edge case: concurrent payments ✓
- [ ] Edge case: suspension rules ✓
- [ ] Performance: <500ms response time ✓
- [ ] Audit trail: entries created ✓
- [ ] Rollback: on error ✓

### Production Monitoring
- [ ] Error rate < 1%
- [ ] Failed payments < 0.1%
- [ ] Ledger consistency = 100%
- [ ] Average response < 500ms
- [ ] P95 response < 2s

## Testing Commands

```bash
# Run all tests
npm test

# Run and watch
npm test -- --watch

# Coverage report
npm test -- --coverage

# Specific test file
npm test -- error-handler.test.ts

# Specific test pattern
npm test -- --testNamePattern="Payment"

# Coverage threshold check
npm test -- --coverage --coverageReporters=text-summary

# Clear cache (if having issues)
npm test -- --clearCache
```

## Debugging Tests

```typescript
// Add debug logging
it("should process payment", async () => {
  console.log("Starting payment test");
  const result = await processPayment(...);
  console.log("Result:", result);
  expect(result).toBeDefined();
});

// Use only() to run single test
it.only("should debug this", () => {
  // Only this test runs
});

// Skip test
it.skip("should not run", () => {
  // This test is skipped
});

// Timeout adjustment
it("should wait for slow operation", async () => {
  // ...
}, 10000); // 10 second timeout
```

## Error Monitoring in Production

### Log Errors
```typescript
import { logError } from "@/lib/error-handler";

try {
  // operation
} catch (error) {
  logError(error, "/api/bill/[id]/payment", userId);
  // Log is stored and can be retrieved
}
```

### View Error Statistics
```typescript
import { getErrorStatistics, getErrorLogs } from "@/lib/error-handler";

// Get stats
const stats = getErrorStatistics();
console.log(stats);
// {
//   totalErrors: 150,
//   errorsByCode: { VALIDATION_ERROR: 45, ... },
//   errorsByStatusCode: { 400: 45, 500: 10, ... }
// }

// Get recent errors
const recentErrors = getErrorLogs(20);
```

## Support Resources

- **Error Handling Docs**: PHASE_6_7_TESTING_GUIDE.md
- **Edge Cases**: src/lib/edge-case-handler.ts
- **Error Handler**: src/lib/error-handler.ts
- **Test Examples**: src/__tests__/*.test.ts
- **Jest Config**: jest.config.js

## Quick Diagnosis

### "Test timeout"
→ Increase testTimeout in jest.config.js

### "Cannot find module"
→ Check module paths in jest.config.js moduleNameMapper

### "Database connection failed"
→ Verify DATABASE_URL in jest.config.js or .env.test

### "Tests pass locally but fail in CI"
→ Check environment variables and database setup in CI config

### "Coverage not improving"
→ Look at coverage report: `npm test -- --coverage`

## Next Phase

**Phase 8: Production Deployment & Monitoring**
- CI/CD pipeline setup
- Error monitoring (Sentry)
- Performance monitoring
- Automated alerts
- Runbooks for operations
