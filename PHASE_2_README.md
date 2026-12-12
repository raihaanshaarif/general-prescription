# Phase 2: Data Migration to Creative Ledger Model

## Quick Start

```bash
# 1. Run migration (creates backup automatically)
npm run migrate:creative-ledger

# 2. Verify success
npm run migrate:creative-ledger:verify

# Review the output - all checks should pass ✅
```

## What This Phase Does

Migrates your existing billing data from the old system to the new Creative Ledger financial tracking system:

```
Old System              Migration              New System
───────────            ─────────              ──────────
billing         ──>    migrate-to-      ──>   bill
                       creative-ledger
transaction_    ──>                     ──>   payment_
history                (step 2-6)            transaction
                                       ──>   patient_ledger
                                       ──>   ledger_audit
```

## Step-by-Step Process

### Step 1: Pre-Migration Checklist

- [ ] Close all API calls and user sessions
- [ ] Backup database manually (extra safety)
- [ ] Run on development first to test
- [ ] Have rollback plan ready

### Step 2: Run Migration

```bash
npm run migrate:creative-ledger
```

This automatically:

1. **Creates backup** - Saves old data to `backups/billing-backup-YYYY-MM-DD-TIMESTAMP.json`
2. **Creates ledgers** - One `PatientLedger` per patient
3. **Migrates billings** - Old `billing` → new `bill` records
   - Assigns bill numbers: BILL-1000, BILL-1001, etc.
   - Calculates: netAmount = subtotal - discount
   - Sets status to "open" initially
4. **Migrates payments** - Old `transaction_history` → new `payment_transaction`
   - Assigns receipt numbers: RCP-5000, RCP-5001, etc.
   - Links to correct Bill and PatientLedger
5. **Recalculates amounts** - Updates Bill with:
   - paidAmount = sum of all payments
   - dueAmount = netAmount - paidAmount
   - billStatus = open | partial | settled
6. **Updates ledgers** - Recalculates PatientLedger totals:
   - totalBilledAmount = sum of all Bill.netAmount
   - totalPaidAmount = sum of all payments
   - totalDueAmount = totalBilled - totalPaid
7. **Validates everything** - Runs integrity checks

### Step 3: Review Output

```
🚀 Starting Creative Ledger Model Data Migration...
   Timestamp: 2024-06-05T10:30:45.123Z

📦 Creating backup of old billing data...
✅ Backup created: /backups/billing-backup-2024-06-05-1717580123.json

📋 Creating PatientLedger records...
✓ Created ledger for patient 1
✓ Created ledger for patient 2
... (more ledgers)
✅ Created 45 patient ledgers

💵 Migrating Billing records to Bills...
✓ Migrated billing 1 → Bill BILL-1000
✓ Migrated billing 2 → Bill BILL-1001
... (more bills)
✅ Migrated 523 billing records to Bills

💳 Migrating TransactionHistory to PaymentTransactions...
✓ Migrated transaction 1 → Payment RCP-5000
✓ Migrated transaction 2 → Payment RCP-5001
... (more payments)
✅ Migrated 1204 transactions to PaymentTransactions

🔄 Updating Bill paid amounts and statuses...
✅ Updated 523 bills with payment amounts

📊 Updating PatientLedger totals...
✅ Updated 45 patient ledgers

✔️  Validating migration integrity...

📈 Checksum Validation:
   Old system billed: 125,450.50 BDT
   New system billed: 125,450.50 BDT
✅ Billing amount checksum valid

💳 Payment Checksum Validation:
   Old system payments: 98,230.75 BDT
   New system payments: 98,230.75 BDT
✅ Payment amount checksum valid

✅ All bills have associated ledgers
✅ No orphaned payment transactions

============================================================
MIGRATION SUMMARY
============================================================

📊 Statistics:
   Patients processed: 45
   Ledgers created: 45
   Bills created: 523
   Payments created: 1,204

✅ All validations passed!

============================================================
```

### Step 4: Verify Migration

Run verification checks:

```bash
npm run migrate:creative-ledger:verify
```

This runs 10 automated checks:

```
🔍 Running ledger migration verification...

✅ Billing Amount Checksum
   Totals match: 125,450.50 BDT

✅ Payment Amount Checksum
   Totals match: 98,230.75 BDT

✅ No Orphaned Bills
   All bills have associated ledgers

✅ No Orphaned Payments
   All payments have associated bills

✅ All Patients Have Ledgers
   All 45 patients have ledgers

✅ Bill Count Match
   523 bills migrated

✅ Payment Count Match
   1204 payments migrated

✅ Ledger Calculations
   All 45 ledger calculations verified

✅ Bill Status Accuracy
   All 523 bill statuses correct

✅ Audit Trail Present
   142 audit entries recorded

============================================================
VERIFICATION SUMMARY
============================================================

✅ Passed: 10
❌ Failed: 0
⚠️  Warnings: 0

🎉 All critical verifications passed!
```

## Data Mapping Reference

### Patient Billing Transformation

**Old System Record:**
```
Billing {
  id: 42
  patientId: 5
  appointmentId: 120
  type: "Root Canal"
  total: 5000
  discount: 500
}
```

**Becomes in New System:**
```
Bill {
  id: 1001 (auto-assigned)
  billNumber: "BILL-1000"
  patientId: 5
  ledgerId: 5 (links to PatientLedger)
  appointmentId: 120
  treatmentType: "Root Canal"
  treatmentDescription: "Migrated from old billing system"
  subtotal: 5000
  discountValue: 500
  netAmount: 4500 (5000 - 500)
  paidAmount: 0 (calculated from payments)
  dueAmount: 4500
  billStatus: "open" (calculated)
}
```

### Payment Transformation

**Old System Record:**
```
TransactionHistory {
  id: 88
  billingId: 42
  amount: 2000
  paymentMethod: "Cash"
  createdAt: 2024-06-01
}
```

**Becomes in New System:**
```
PaymentTransaction {
  id: 2001 (auto-assigned)
  receiptNumber: "RCP-5000"
  billId: 1001 (links to migrated Bill)
  patientId: 5 (from Bill)
  ledgerId: 5 (from Bill)
  amount: 2000
  paymentMethod: "Cash"
  paymentDate: 2024-06-01
  recordedBy: 1 (system user)
}
```

After all payments are linked, the Bill is updated:
```
Bill.paidAmount = 2000 (from payments)
Bill.dueAmount = 2500 (4500 - 2000)
Bill.billStatus = "partial" (has some payment but not settled)
```

## File Locations

```
dental-management/
├── scripts/
│   ├── migrate-to-creative-ledger.ts    ← Main migration script
│   ├── verify-ledger-migration.ts       ← Verification script
│   └── run-script.js                    ← Script runner
├── backups/                              ← Auto-created backup directory
│   └── billing-backup-2024-06-05-*.json ← Your backup files
├── MIGRATION_GUIDE.md                   ← Detailed guide
├── package.json                         ← Update with new scripts
└── prisma/
    └── schema.prisma                    ← New ledger tables
```

## Available Commands

```bash
# Run full migration with validation
npm run migrate:creative-ledger

# Verify migration success
npm run migrate:creative-ledger:verify

# View all backup files
ls -la backups/

# Open Prisma Studio to inspect data
npm run db:studio
```

## Rollback Procedure

If something goes wrong:

### Option 1: Restore from Backup (Recommended)

```bash
# 1. Find the backup
ls -la backups/

# 2. Stop the app
# Press Ctrl+C or close terminal

# 3. Restore database
# For PostgreSQL:
psql -h localhost dental_management < backups/billing-backup-2024-06-05-TIMESTAMP.sql

# 4. Restart app
npm run dev
```

### Option 2: Manual Cleanup

If you prefer to keep the database and just clean the migration:

```bash
# Run in database (PostgreSQL):
DELETE FROM payment_transaction WHERE created_at > '2024-06-05'::date;
DELETE FROM bill WHERE created_at > '2024-06-05'::date;
DELETE FROM patient_ledger WHERE created_at > '2024-06-05'::date;
DELETE FROM ledger_audit WHERE created_at > '2024-06-05'::date;
```

## Expected Migration Time

- **1,000 records**: ~5 seconds
- **10,000 records**: ~30 seconds
- **50,000 records**: ~2 minutes
- **100,000+ records**: ~5-10 minutes

## Backup Details

Backup is automatically created at:
```
backups/billing-backup-YYYY-MM-DD-TIMESTAMP.json
```

Contents include:
- All billing records
- All related transactions
- All relationships
- Timestamps

Size: ~50% of original database size

## After Successful Migration

### 1. Verify New Interface Works

```typescript
// Test the new Patient Ledger Manager
<PatientLedgerManager
  patientId={patientId}
  isOpen={true}
/>
```

### 2. Check Specific Patient Data

```bash
npm run db:studio

# Navigate to:
# patient_ledger → Find patient
# View their bills and payments
# Verify calculations are correct
```

### 3. Monitor for Issues

Watch for the first week:
- Error logs for any anomalies
- Payment recording accuracy
- Ledger calculations
- Aging report correctness

### 4. Update Documentation

Update your team on:
- New payment recording process
- New ledger interface
- Aging reports
- Adjustment workflow

### 5. Delete Old Tables (after 2-4 weeks)

Once confident everything works:

```bash
# In your database:
DROP TABLE transaction_history;
DROP TABLE billing;
```

## Verification Checks

The migration automatically checks:

| Check | What It Verifies |
|-------|-----------------|
| Billing Checksum | Sum of old billings = sum of new bills |
| Payment Checksum | Sum of old payments = sum of new payments |
| No Orphaned Bills | All bills linked to ledgers |
| No Orphaned Payments | All payments linked to bills |
| Ledger Coverage | All patients have ledgers |
| Ledger Calculations | All totals calculate correctly |
| Bill Status Accuracy | Bill status matches payment status |

All checks must pass for successful migration.

## Troubleshooting

### Migration Fails with "Duplicate Key"

**Cause**: Re-running migration after partial success

**Fix**: 
- Restore from backup and try again
- OR manually clean up created records

### Checksum Validation Fails

**Cause**: Data inconsistency in old system

**Fix**:
- Check for orphaned records in old billing table
- Verify all transactions have associated billings
- Look for decimal rounding errors

### Missing Some Payments

**Cause**: Transactions linked to non-existent billings

**Fix**:
- Check migration logs for orphaned transaction warnings
- These are noted but don't stop migration

### Performance Issues During Migration

**Cause**: Large dataset

**Fix**:
- Run during off-hours
- Close all other database connections
- Increase database timeout settings

## Next Steps

After successful Phase 2 migration:

1. **Phase 5**: Implement business rules (suspension, collections)
2. **Phase 6**: Advanced error handling and edge cases
3. **Phase 7**: Complete test suite and documentation

## Questions?

Refer to:
- MIGRATION_GUIDE.md - Detailed migration guide
- LEDGER_INTEGRATION_GUIDE.md - UI integration guide
- prisma/schema.prisma - Database schema
- src/app/api/ - API implementations

## Command Summary

```bash
# Quick migration with verification
npm run migrate:creative-ledger && npm run migrate:creative-ledger:verify

# Or step by step:
npm run migrate:creative-ledger        # Run migration
npm run migrate:creative-ledger:verify # Verify success
npm run db:studio                      # Inspect data
```

That's it! Your data is now in the new Creative Ledger Model. 🎉
