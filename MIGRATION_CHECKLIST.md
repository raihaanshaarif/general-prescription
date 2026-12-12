# Phase 2: Migration Quick Start Checklist

## Pre-Migration (5 minutes)

- [ ] Stop all API traffic
- [ ] Close all user sessions
- [ ] Verify database connectivity: `npm run db:studio` (should open without errors)
- [ ] Test on development database first

## Run Migration (30 seconds to 5 minutes)

```bash
npm run migrate:creative-ledger
```

✅ **What you should see**:
- Creating backup...
- Creating ledgers...
- Migrating bills...
- Migrating payments...
- Validating...
- ✅ All validations passed!

❌ **If it fails**: Don't panic! Old data is untouched. See Rollback section.

## Verify Success (30 seconds)

```bash
npm run migrate:creative-ledger:verify
```

✅ **All 10 checks should pass**:
- ✅ Billing Amount Checksum
- ✅ Payment Amount Checksum
- ✅ No Orphaned Bills
- ✅ No Orphaned Payments
- ✅ All Patients Have Ledgers
- ✅ Bill Count Match
- ✅ Payment Count Match
- ✅ Ledger Calculations
- ✅ Bill Status Accuracy
- ✅ Audit Trail Present

## Post-Migration (immediate)

- [ ] Check Prisma Studio: `npm run db:studio`
  - Go to `patient_ledger` table
  - Click on a patient
  - Verify they have bills and payments
- [ ] Start the application: `npm run dev`
- [ ] Test Patient Ledger Manager in UI
- [ ] Record a test payment to verify it works
- [ ] Check error logs for any issues

## Expected Numbers

| Item | Typical Volume |
|------|--|
| Patients Processed | 20-100 |
| Ledgers Created | 20-100 |
| Bills Migrated | 100-5,000 |
| Payments Migrated | 100-10,000 |
| Migration Time | <5 min |
| Verification Time | <1 min |

## Data Backup Location

```
backups/billing-backup-2024-06-05-1717580123.json
```

Keep this file safe for 2-4 weeks.

## Commands Reference

```bash
# Migration
npm run migrate:creative-ledger

# Verification
npm run migrate:creative-ledger:verify

# Inspect data
npm run db:studio

# View backups
ls -la backups/

# View migration logs
npm run migrate:creative-ledger 2>&1 | tee migration.log
```

## Rollback (if needed)

**If migration fails or looks wrong:**

```bash
# 1. Restore from backup
# Get the backup file name:
ls -la backups/

# Then restore (example for PostgreSQL):
# psql -h localhost dental_management < backups/billing-backup-2024-06-05-TIMESTAMP.sql

# 2. Or just delete created records:
# npx prisma db execute "
#   DELETE FROM payment_transaction;
#   DELETE FROM bill;
#   DELETE FROM patient_ledger;
#   DELETE FROM ledger_audit;
# "

# 3. Restart app
npm run dev
```

## Common Issues & Quick Fixes

| Issue | Solution |
|-------|----------|
| "Duplicate key" error | Restore backup and try again |
| Checksum mismatch | Check for orphaned records in old billing table |
| Missing some payments | Check migration logs for warnings |
| Verification fails | Review the failed check message |
| Permission denied | Run with `sudo` or check database user permissions |

## Success Indicators

After migration, you should be able to:

✅ See PatientLedger in Prisma Studio  
✅ See Bills with numbers BILL-1000+  
✅ See PaymentTransactions with receipts RCP-5000+  
✅ Open Patient Ledger Manager in appointment  
✅ See correct financial totals  
✅ Record new payments  

## Next Steps (After Successful Migration)

1. **Monitor for 1 week**
   - Watch error logs
   - Verify payments record correctly
   - Check ledger calculations

2. **Update documentation**
   - Tell team about new UI
   - Update procedures for billing
   - Update training materials

3. **Delete old tables** (after 2-4 weeks if confident)
   ```bash
   # Only after confirming everything works!
   # npx prisma db execute "
   #   DROP TABLE transaction_history;
   #   DROP TABLE billing;
   # "
   ```

## Questions?

See these files:
- `PHASE_2_README.md` - Detailed guide
- `MIGRATION_GUIDE.md` - Comprehensive reference
- `LEDGER_INTEGRATION_GUIDE.md` - UI integration

## Full Migration Command (One Line)

```bash
npm run migrate:creative-ledger && npm run migrate:creative-ledger:verify && echo "✅ Migration complete!"
```

---

**You're ready! Run this command to start:**

```bash
npm run migrate:creative-ledger
```
