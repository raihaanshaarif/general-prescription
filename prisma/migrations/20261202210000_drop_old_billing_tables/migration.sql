-- The old billing, transaction history, prosthodontics and treatment plan
-- record tables were replaced by the ledger (bills, payment_transactions) and
-- the prescription's treatment plans. Nothing in the app reads them any more.

-- Safety: refuse to drop old billing rows that were never moved to the ledger.
DO $$
BEGIN
  IF (SELECT count(*) FROM "billings") > 0 AND (SELECT count(*) FROM "bills") = 0 THEN
    RAISE EXCEPTION 'The old billings table has rows but the ledger (bills) is empty: the ledger migration was never run on this database. Restore from backup and ask before dropping these tables.';
  END IF;
END $$;

DROP TABLE IF EXISTS "transaction_history";
DROP TABLE IF EXISTS "billings";
DROP TABLE IF EXISTS "treatment_plan_records";
DROP TABLE IF EXISTS "prosthodontics";
DROP TYPE IF EXISTS "BillingType";
DROP TYPE IF EXISTS "PaymentMethod";
