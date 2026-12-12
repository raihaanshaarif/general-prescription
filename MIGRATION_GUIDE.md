# Phase 2: Data Migration Guide

## Overview

This guide explains how to migrate existing billing data from the old billing system to the new Creative Ledger Model.

**⚠️ IMPORTANT**: This is a one-way migration. Always backup your data before running.

## Prerequisites

- ✅ Database has Creative Ledger tables (from Phase 1)
- ✅ No concurrent API calls during migration
- ✅ Recent backup of database
- ✅ All dependencies installed

## What Gets Migrated

### Source Tables (Old System)
- `billing` → Patient treatment billing records
- `transaction_history` → Payment records

### Target Tables (New System)
- `patient_ledger` → Patient financial accounts (one per patient)
- `bill` → Individual treatment bills
- `payment_transaction` → Payment records with receipts
- `ledger_audit` → Audit trail (auto-created during migration)

## Migration Process

### Step 1: Backup Current Data

The migration script automatically creates a backup:

```bash
# Backup will be created in: /backups/billing-backup-YYYY-MM-DD-TIMESTAMP.json
npm run migrate:creative-ledger
```

### Step 2: Run Migration

```bash
# Full migration with validation
npm run migrate:creative-ledger

# Or with tsx directly
npx tsx scripts/migrate-to-creative-ledger.ts
```

The script performs 7 steps:

1. **Backup Old Data** - Creates JSON backup in `/backups/`
2. **Create PatientLedgers** - One ledger per patient with totals initialized to 0
3. **Migrate Billings** - Creates Bill records from old Billing table
   - Generates unique bill numbers (BILL-1000, BILL-1001, etc.)
   - Calculates net amount (subtotal - discount)
   - Sets initial status to "open"
4. **Migrate Transactions** - Creates PaymentTransaction records
   - Generates unique receipt numbers (RCP-5000, RCP-5001, etc.)
   - Links payments to Bills and PatientLedgers
5. **Update Bill Amounts** - Recalculates paid/due amounts from payments
   - Determines final bill status (open/partial/settled)
6. **Update Ledger Totals** - Recalculates patient account totals
   - totalBilledAmount = sum of all Bill.netAmount
   - totalPaidAmount = sum of all payment amounts
   - totalDueAmount = totalBilled - totalPaid
7. **Validate Migration** - Runs integrity checks
   - Billing amount checksums
   - Payment amount checksums
   - No orphaned records

### Step 3: Review Migration Summary

After migration completes, review the output:

```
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

## Data Mapping

### Billing → Bill

| Old Field | New Field | Notes |
|-----------|-----------|-------|
| id | (unused) | Old ID not carried forward |
| total | subtotal | Original billing amount |
| discount | discountValue | Fixed discount in BDT |
| type | treatmentType | Type of treatment |
| created_at | createdAt | Bill creation date |
| appointmentId | appointmentId | Links to appointment |
| patientId | patientId | Links to patient |
| (new) | billNumber | Generated: BILL-1000+ |
| (new) | ledgerId | Links to patient ledger |
| (new) | netAmount | subtotal - discount |

### TransactionHistory → PaymentTransaction

| Old Field | New Field | Notes |
|-----------|-----------|-------|
| id | (unused) | Old ID not carried forward |
| amount | amount | Payment amount |
| paymentMethod | paymentMethod | How payment was made |
| createdAt | paymentDate | When payment was received |
| billingId | billId | Links to Bill (via migration) |
| (new) | receiptNumber | Generated: RCP-5000+ |
| (new) | patientId | From linked Bill |
| (new) | ledgerId | From linked Bill |

## Validation Checks

The migration validates:

### 1. Billing Amount Checksum
```
Old system: SUM(billing.total - billing.discount)
New system: SUM(bill.netAmount)
⚠️  Must match within 0.01 BDT
```

### 2. Payment Amount Checksum
```
Old system: SUM(transaction_history.amount)
New system: SUM(payment_transaction.amount)
⚠️  Must match within 0.01 BDT
```

### 3. Data Integrity
- ✅ All bills have associated ledgers
- ✅ No orphaned payment transactions
- ✅ All patient ledgers created
- ✅ Payment amounts <= bill net amounts

## Rollback Procedure

If validation fails, you have two options:

### Option 1: Restore from Backup (Recommended)

```bash
# 1. Identify the backup file
ls -la backups/

# 2. Stop the application
npm run stop  # or Ctrl+C if running dev

# 3. Restore database from backup using your DB tool:
# For PostgreSQL:
psql -h localhost dental_management < backups/billing-backup-2024-06-05-1717580123.sql

# 4. Restart application
npm run dev
```

### Option 2: Manual Cleanup

If you want to keep the database and just clean up the migration:

```bash
# Delete all migrated data (requires manual SQL execution)
# ⚠️ ONLY if you understand the implications

npx prisma db execute "
  DELETE FROM payment_transaction WHERE id > 0;
  DELETE FROM bill WHERE id > 0;
  DELETE FROM patient_ledger WHERE id > 0;
  DELETE FROM ledger_audit WHERE id > 0;
"
```

## What Happens to Old Tables?

Old tables are **NOT deleted** during migration:
- `billing` - Remains for historical reference
- `transaction_history` - Remains for historical reference

You can safely delete them after confirming migration success:

```bash
# After confirming everything works for 1-2 weeks:
npx prisma db execute "DROP TABLE billing; DROP TABLE transaction_history;"
```

## Testing the Migration

### 1. Test on Development Database

```bash
# Ensure you're using development database
echo "DATABASE_URL=postgresql://user:pass@localhost:5432/dental_dev" > .env.local

# Run migration
npm run migrate:creative-ledger

# Verify results
npm run db:studio  # Opens Prisma Studio to inspect data
```

### 2. Verify Specific Patient Data

```typescript
// Check a specific patient's ledger
const ledger = await prisma.patientLedger.findUnique({
  where: { patientId: 42 },
  include: {
    bills: { include: { paymentTransactions: true } }
  }
});

// Should show:
// - All bills for patient
// - All payments for each bill
// - Correct total amounts
```

### 3. Run Data Consistency Checks

```bash
# After migration, run these checks:

# Check for orphaned bills
SELECT COUNT(*) FROM bill WHERE ledger_id IS NULL;  # Should be 0

# Check for orphaned payments
SELECT COUNT(*) FROM payment_transaction WHERE bill_id IS NULL;  # Should be 0

# Check billing checksum
SELECT 
  (SELECT SUM(total - discount) FROM billing) as old_total,
  (SELECT SUM(net_amount) FROM bill) as new_total;
  # Should match (within 0.01)
```

## Common Issues & Solutions

### Issue: Migration Fails with "Duplicate Bill Number"

**Cause**: Re-running migration after partial success

**Solution**: 
1. Either rollback completely
2. Or delete newly created records and re-run
3. Or update the starting bill number in the script

### Issue: Checksum Validation Fails

**Cause**: Discrepancy between old and new data

**Solutions**:
1. Check for orphaned records in old tables
2. Verify all transactions have associated billings
3. Look for decimal rounding errors

### Issue: Missing Payments in New System

**Cause**: Transactions linked to non-existent billings

**Solution**: Check migration logs for warnings about orphaned transactions

### Issue: Patient Ledger Totals Don't Match

**Cause**: Concurrent billing changes during migration

**Solution**: Stop all API traffic, backup, and re-run migration

## After Successful Migration

### 1. Update Application Configuration

```typescript
// In your appointment editor or billing components:
// Start using new APIs instead of old ones

import { PatientLedgerManager } from "@/components/ledger";

// Old approach (deprecated):
// <BillingComponent billing={bill} />

// New approach:
// <PatientLedgerManager patientId={patientId} />
```

### 2. Monitor for Issues

For the first week after migration:
- Monitor error logs
- Verify all payments are recorded correctly
- Check ledger calculations match expectations
- Run daily data consistency checks

### 3. Update Documentation

Update user guides to reference:
- New Patient Ledger interface
- New payment recording process
- Aging report feature
- Adjustment request workflow

### 4. Gradual Old Data Deletion

After 2-4 weeks of successful operation:

```bash
# Delete old billing tables
npx prisma db execute "DROP TABLE transaction_history; DROP TABLE billing;"

# This frees up database space
```

## Performance Considerations

- Migration speed depends on volume:
  - 1,000 bills: ~5 seconds
  - 10,000 bills: ~30 seconds
  - 50,000 bills: ~2 minutes
  - 100,000+ bills: ~5-10 minutes

- Backup size: ~50% of original database size

## Support & Troubleshooting

If issues occur:

1. **Check migration logs** in `/backups/migration-TIMESTAMP.log`
2. **Review validation errors** in console output
3. **Restore from backup** if necessary
4. **Contact development team** with error details

## Migration Checklist

Before running migration:

- [ ] Recent database backup exists
- [ ] All users notified of maintenance window
- [ ] Development environment tested
- [ ] Staging environment tested (if available)
- [ ] Rollback plan reviewed
- [ ] Error monitoring configured
- [ ] API endpoints tested post-migration

After successful migration:

- [ ] Verify old data tables still exist
- [ ] Test all ledger components in UI
- [ ] Verify payment recording works
- [ ] Check aging reports display correctly
- [ ] Confirm adjustment workflow functions
- [ ] Monitor error logs for issues
- [ ] Update user documentation
- [ ] Train staff on new interface

## Files Involved

- `scripts/migrate-to-creative-ledger.ts` - Main migration script
- `scripts/run-script.js` - Script runner utility
- `package.json` - NPM scripts (migrate:creative-ledger)
- `backups/` - Backup directory (auto-created)

## Questions?

Refer to:
- LEDGER_INTEGRATION_GUIDE.md - UI integration
- prisma/schema.prisma - Database schema
- src/app/api/ - API endpoint implementations
