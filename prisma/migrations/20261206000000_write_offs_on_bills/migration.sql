-- Write-offs now lower the bills themselves (as approved "write-off" adjustments), instead of
-- only being subtracted from the patient's ledger total. This applies the write-offs already
-- made to each patient's bills, oldest bill first, and makes each ledger's due the sum of its
-- bills' dues. Bill statuses are also brought in line with what is still due, so a bill
-- cleared by a discount shows as settled.
BEGIN;

DO $$
DECLARE
  w RECORD;
  b RECORD;
  remaining NUMERIC(12,2);
  share NUMERIC(12,2);
BEGIN
  FOR w IN
    SELECT * FROM "write_offs" wo
    WHERE NOT EXISTS (
      SELECT 1 FROM "bill_adjustments" a
      WHERE a."license_id" = wo."license_id" AND a."adjustment_number" LIKE wo."write_off_number" || '-B%'
    )
    ORDER BY wo."created_at", wo."id"
  LOOP
    remaining := w."total_amount";
    FOR b IN
      SELECT "id", "due_amount" FROM "bills"
      WHERE "ledger_id" = w."ledger_id" AND "due_amount" > 0
      ORDER BY "created_at", "id"
    LOOP
      EXIT WHEN remaining <= 0;
      share := LEAST(remaining, b."due_amount");
      INSERT INTO "bill_adjustments"
        ("license_id", "adjustment_number", "bill_id", "ledger_id", "patient_id", "adjustment_type", "adjustment_amount",
         "adjustment_reason", "requested_by", "requested_at", "status", "approved_by", "approved_at", "implemented_at", "created_at", "updated_at")
      VALUES
        (w."license_id", w."write_off_number" || '-B' || b."id", b."id", w."ledger_id", w."patient_id", 'write-off', share,
         w."reason", w."requested_by", w."created_at", 'approved', w."approved_by", w."approved_at", w."approved_at", w."created_at", CURRENT_TIMESTAMP);
      UPDATE "bills"
        SET "due_amount" = "due_amount" - share,
            "bill_status" = CASE WHEN "due_amount" - share <= 0 THEN 'written-off' ELSE "bill_status" END
        WHERE "id" = b."id";
      remaining := remaining - share;
    END LOOP;
  END LOOP;
END $$;

-- Status follows what is still due (discounts and waivers count, not only payments)
UPDATE "bills" SET "bill_status" = 'settled'
  WHERE "due_amount" <= 0 AND "net_amount" > 0 AND "bill_status" IN ('open', 'partial');
UPDATE "bills" SET "bill_status" = 'partial'
  WHERE "due_amount" > 0 AND "due_amount" < "net_amount" AND "bill_status" = 'open';

-- A ledger's due is what its bills still owe
UPDATE "patient_ledgers" l
  SET "total_due_amount" = COALESCE((SELECT SUM(b."due_amount") FROM "bills" b WHERE b."ledger_id" = l."id"), 0);

COMMIT;
