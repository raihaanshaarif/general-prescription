# Phase 6 & 7: Error Handling, Edge Cases, and Testing

## Overview

**Phase 6** implements comprehensive error handling and edge case management across the financial system.
**Phase 7** provides full testing coverage with unit, integration, and E2E test suites.

## Phase 6: Error Handling & Edge Cases

### 1. Error Handling System (`src/lib/error-handler.ts`)

Custom error classes for all scenarios:

```typescript
// Standard errors
new ValidationError("Invalid input", { field: "email" });
new NotFoundError("Patient", 42);
new UnauthorizedError("Access denied");
new ForbiddenError("Insufficient permissions");

// Business logic errors
new BusinessRuleViolationError(
  "DISCOUNT_LIMIT",
  "Discount exceeds policy",
  { maxDiscount: 1000 }
);

// Database errors
new DatabaseError("Connection failed");
new TransactionError("Transaction rolled back");

// Rate limiting
new RateLimitError("Too many requests", 60); // Retry after 60s
```

**Error Response Format:**
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid input",
    "details": { "field": "email" }
  },
  "statusCode": 400
}
```

### 2. Edge Case Handlers (`src/lib/edge-case-handler.ts`)

#### Concurrent Payment Detection
```typescript
// Prevent double-payment on same bill
const concurrent = await checkConcurrentPayment(billId);
if (concurrent.hasConflict) {
  throw new ConflictError("Payment in progress");
}
```

#### Duplicate Payment Prevention
```typescript
// Detect payment within 5-minute window
const duplicate = await checkDuplicatePayment(
  billId,
  new Decimal("1000"),
  "cash"
);
if (duplicate.isDuplicate) {
  return duplicate.existingPayment; // Return original
}
```

#### Bill State Validation
```typescript
// Check if bill is in valid state for payment
const validation = await validateBillForPayment(billId);
if (!validation.valid) {
  // Cannot pay on settled/written-off bills
}
```

#### Account Suspension Check
```typescript
// Block operations on suspended accounts
const suspended = await checkAccountSuspension(patientId);
if (suspended.isSuspended) {
  throw new ConflictError(`Account suspended: ${suspended.reason}`);
}
```

#### Ledger Consistency Verification
```typescript
// Verify paid + due = billed
const consistency = await validateLedgerConsistency(ledgerId);
if (!consistency.isConsistent) {
  console.error("Ledger corruption detected:", consistency.errors);
  // Alert ops team
}
```

#### Safe Payment Processing
```typescript
// All-in-one safety check for payments
const payment = await safeProcessPayment(
  billId,
  amount,
  paymentMethod,
  { transactionRef, performedBy }
);

if (payment.readyForPayment) {
  // Proceed with payment
}
```

### 3. State Transition Validation

**Bill Status Transitions:**
```
open ──→ partial ──→ settled ✓
  └─────────────────┘
  └──→ written-off ✓

settled ✗ (no transitions allowed)
written-off ✗ (no transitions allowed)
```

**Account Status Transitions:**
```
active ←→ suspended ✓
  └──→ closed ✓

closed ✗ (no transitions allowed)
```

**Validation Usage:**
```typescript
const result = validateBillStateTransition("open", "partial");
if (!result.valid) {
  throw new ConflictError(result.reason);
}
```

### 4. Audit Trail Management

**Requirements:**
- Every financial transaction must have audit entry
- Entries must be chronologically ordered
- Must include action, timestamp, performer, and details

**Validation:**
```typescript
const auditValidation = validateAuditTrailForBill(billId);
if (!auditValidation.isComplete) {
  // Alert: Missing audit trail
  console.error(auditValidation.issues);
}
```

### 5. Concurrent Operation Handling

**Lock-Based Synchronization:**
```typescript
// Ensures operations on same resource don't conflict
const result = await withLock(`payment:${billId}`, async () => {
  // Only one concurrent operation allowed per billId
  return await processPayment(billId, amount);
});
```

### 6. Idempotency & Retry Logic

**Caching for Idempotency:**
```typescript
// Prevent duplicate processing of same request
const cached = getIdempotentResult(idempotencyKey);
if (cached) return cached;

const result = await processPayment(...);
cacheIdempotentResult(idempotencyKey, result);
```

**Automatic Retry with Exponential Backoff:**
```typescript
// Retry transient failures
const result = await withRetry(
  () => processDatabaseOperation(),
  3, // max retries
  100 // initial delay ms
);
// Delays: 100ms, 200ms, 400ms
```

### 7. Error Monitoring

**Error Logging:**
```typescript
// Automatically logged for all errors
logError(error, endpoint, userId);

// View recent errors
const logs = getErrorLogs(100);

// Get statistics
const stats = getErrorStatistics();
// {
//   totalErrors: 150,
//   errorsByCode: { VALIDATION_ERROR: 45, ... },
//   errorsByStatusCode: { 400: 45, 500: 10, ... }
// }
```

## Phase 7: Testing & Documentation

### 1. Test Structure

```
src/__tests__/
├── error-handler.test.ts          # Error system tests
├── edge-case-handler.test.ts       # Edge case tests
├── payment-workflow.integration.test.ts  # Integration tests
├── setup.ts                        # Jest setup
└── fixtures/
    └── mock-data.ts               # Test data
```

### 2. Unit Tests

#### Test Error Handling
```bash
npm test -- error-handler.test.ts
```

Coverage:
- ✅ All error classes
- ✅ Error response formatting
- ✅ Prisma error handling
- ✅ State transitions
- ✅ Audit trail validation
- ✅ Retry logic
- ✅ Idempotency caching

#### Test Edge Cases
```bash
npm test -- edge-case-handler.test.ts
```

Coverage:
- ✅ Payment validation
- ✅ Bill state validation
- ✅ Concurrent payment detection
- ✅ Ledger consistency
- ✅ Account suspension rules
- ✅ Payment plan requirements

### 3. Integration Tests

```bash
npm test -- payment-workflow.integration.test.ts
```

**Test Scenarios:**

1. **Complete Payment Flow**
   - Create bill → Record payment → Settle bill
   - Maintain ledger consistency
   - Generate audit trail

2. **Partial Payments**
   - Multiple payments on single bill
   - Prevent overpayment
   - Correct status transitions

3. **Discounts**
   - Apply discount within limits
   - Prevent discount exceeding max
   - Adjust invalid discounts

4. **Adjustments**
   - Create pending adjustment
   - Approve and update bill
   - Reject without changes

5. **Account Health**
   - Calculate health score
   - Auto-suspend overdue
   - Unsuspend on completion

6. **Write-offs**
   - Validate write-off amount
   - Apply and update ledger
   - Enforce per-bill/per-patient limits

7. **Aging Reports**
   - Categorize by days overdue
   - Calculate aging totals
   - Generate collection lists

### 4. Test Configuration

**Jest Config:**
```javascript
// jest.config.js
module.exports = {
  testEnvironment: "node",
  roots: ["<rootDir>/src"],
  testMatch: ["**/__tests__/**/*.test.ts"],
  transform: { "^.+\\.ts$": ["@swc/jest"] },
  collectCoverageFrom: ["src/**/*.ts"],
  testTimeout: 30000,
};
```

**Setup:**
```typescript
// src/__tests__/setup.ts
process.env.DATABASE_URL = "...test...";
process.env.NODE_ENV = "test";

jest.mock("next/navigation");
```

### 5. Running Tests

**Run all tests:**
```bash
npm test
```

**Run specific test file:**
```bash
npm test -- error-handler.test.ts
```

**Run with coverage:**
```bash
npm test -- --coverage
```

**Watch mode (development):**
```bash
npm test -- --watch
```

**Specific test pattern:**
```bash
npm test -- --testNamePattern="Payment Validation"
```

### 6. Coverage Goals

**Target Coverage:**
```
Statements   : 85% (Phase 6-7)
Branches     : 80% (Phase 6-7)
Functions    : 85% (Phase 6-7)
Lines        : 85% (Phase 6-7)
```

**Coverage Report:**
```bash
npm test -- --coverage --coverageReporters=text-summary
```

Output shows:
- File-by-file coverage
- Lines not covered
- Branches not tested

### 7. E2E Testing

**Manual E2E scenarios:**

1. **Happy Path: Complete Payment**
   ```
   1. Create patient
   2. Create bill with discount
   3. Record partial payment
   4. Verify ledger update
   5. Record final payment
   6. Verify bill settled
   ```

2. **Edge Case: Concurrent Payments**
   ```
   1. Create bill
   2. Initiate payment A
   3. Initiate payment B (should be rejected)
   4. Verify payment A processed
   5. Verify payment B rejected
   ```

3. **Error Case: Invalid Discount**
   ```
   1. Create bill
   2. Request discount > limit
   3. Verify adjusted discount applied
   4. Verify warning in audit
   ```

4. **Suspension: Overdue Account**
   ```
   1. Create aged bills
   2. Run enforcement
   3. Verify account suspended
   4. Verify payment blocked
   5. Create payment plan
   6. Record payments
   7. Verify unsuspended
   ```

### 8. Test Data Management

**Mock Data:**
```typescript
export const mockBill = {
  id: 1,
  billNumber: "BILL-1001",
  netAmount: new Decimal("4500.00"),
  paidAmount: new Decimal("0.00"),
  dueAmount: new Decimal("4500.00"),
  billStatus: "open",
};

export const mockPayment = {
  billId: 1,
  paidAmount: new Decimal("2000.00"),
  paymentMethod: "cash",
  receiptNumber: "RCP-20260105-001",
};
```

**Test Database Setup:**
```bash
# Use separate test database
DATABASE_URL=postgresql://test:test@localhost/dental_test npm test
```

### 9. Testing Best Practices

**Do:**
- ✅ Test error paths, not just happy paths
- ✅ Test boundary conditions (0, max, min)
- ✅ Use descriptive test names
- ✅ Group related tests with describe()
- ✅ Use setup/teardown for isolation
- ✅ Mock external dependencies
- ✅ Test state transitions
- ✅ Verify audit trails

**Don't:**
- ❌ Test implementation details
- ❌ Use real APIs in unit tests
- ❌ Create dependencies between tests
- ❌ Use hardcoded timestamps
- ❌ Ignore edge cases
- ❌ Skip error scenarios

### 10. Production Checklist

Before deploying:

- [ ] All unit tests pass
- [ ] All integration tests pass
- [ ] Coverage meets targets (85%+)
- [ ] Error handling tested
- [ ] Edge cases covered
- [ ] Concurrent operations tested
- [ ] Audit trails verified
- [ ] Database constraints tested
- [ ] Rollback scenarios tested
- [ ] Performance acceptable

**Pre-deployment test:**
```bash
npm test -- --coverage
npm run build
npm run lint
npm test:e2e
```

## Files Created

**Phase 6 - Error Handling:**
- `src/lib/error-handler.ts` (300+ lines)
- `src/lib/edge-case-handler.ts` (400+ lines)

**Phase 7 - Testing:**
- `src/__tests__/error-handler.test.ts` (300+ lines)
- `src/__tests__/edge-case-handler.test.ts` (400+ lines)
- `src/__tests__/payment-workflow.integration.test.ts` (500+ lines)
- `src/__tests__/setup.ts` (40 lines)
- `jest.config.js` (25 lines)

## Integration Examples

### Use Error Handler in API Routes

```typescript
// src/app/api/bill/[id]/payment/route.ts
import { 
  ValidationError,
  ConflictError,
  getErrorResponse 
} from "@/lib/error-handler";

export async function POST(req, { params }) {
  try {
    const { amount } = await req.json();

    if (!amount) {
      throw new ValidationError("Amount required");
    }

    const payment = await recordPayment(
      params.id,
      amount
    );

    return NextResponse.json(payment);
  } catch (error) {
    const { error: errBody, statusCode } = getErrorResponse(error);
    return NextResponse.json(errBody, { status: statusCode });
  }
}
```

### Use Edge Case Handler in Business Logic

```typescript
// Process payment safely
import { safeProcessPayment } from "@/lib/edge-case-handler";

const payment = await safeProcessPayment(
  billId,
  amount,
  method,
  { performedBy: userId }
);

// Create transaction with validation
const transaction = await prisma.$transaction(async (tx) => {
  // All validations already passed
  return tx.paymentTransaction.create({
    data: { billId, ...payment },
  });
});
```

### Display Error Messages in UI

```tsx
// components/PaymentForm.tsx
import { useCallback } from "react";

export function PaymentForm({ billId }) {
  const [error, setError] = useState<string | null>(null);

  const handlePayment = useCallback(async (amount) => {
    try {
      const response = await fetch(`/api/bill/${billId}/payment`, {
        method: "POST",
        body: JSON.stringify({ amount }),
      });

      if (!response.ok) {
        const { error } = await response.json();
        setError(error.message); // Show error from server
        return;
      }

      // Success
      setError(null);
    } catch (err) {
      setError("Network error - please try again");
    }
  }, [billId]);

  return (
    <>
      {error && <Alert type="error">{error}</Alert>}
      {/* Form */}
    </>
  );
}
```

## Monitoring & Metrics

**Track these KPIs:**

```
Error Rate:             < 1% of requests (target)
Failed Payments:        < 0.1%
Concurrent Conflicts:   < 0.01%
Ledger Inconsistencies: 0
Rollback Rate:          < 0.1%
Average Response Time:  < 500ms
P95 Response Time:      < 2s
```

**Dashboards:**
- Error frequency by type
- Payment success rate
- Concurrent conflict incidents
- Ledger validation results
- Test coverage trends

## Support & Troubleshooting

### Common Issues

**Test Database Connection Failed**
```bash
# Start test database
docker run -d \
  --name postgres-test \
  -e POSTGRES_DB=dental_test \
  -e POSTGRES_PASSWORD=test \
  -p 5433:5432 \
  postgres:15

# Update jest.config.js:
DATABASE_URL=postgresql://postgres:test@localhost:5433/dental_test npm test
```

**Tests Timing Out**
```bash
# Increase timeout in jest.config.js
testTimeout: 60000 // 60 seconds
```

**Coverage Not Accurate**
```bash
# Clear cache
npm test -- --clearCache
npm test -- --coverage
```

## Next Steps

1. **Production Deployment**
   - Set up CI/CD pipeline
   - Configure error monitoring (Sentry)
   - Set up performance monitoring
   - Configure automated alerts

2. **Advanced Monitoring**
   - Implement distributed tracing
   - Set up ELK stack for logs
   - Configure APM (Application Performance Monitoring)
   - Create dashboards and alerts

3. **Extended Testing**
   - Load testing (k6, JMeter)
   - Chaos engineering tests
   - Penetration testing
   - Compliance testing (GDPR, PCI-DSS)

## References

- Jest Documentation: https://jestjs.io/
- Testing Best Practices: https://kentcdodds.com/blog/common-mistakes-with-react-testing-library
- TypeScript Testing: https://www.typescriptlang.org/docs/handbook/testing.html
