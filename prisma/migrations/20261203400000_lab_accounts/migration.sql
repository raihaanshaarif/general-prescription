-- Labs as records, payments to labs with what each case still owes, and a history of each case.
-- Existing data moves over: every lab name typed into a case becomes a lab (one per clinic and
-- name), cases are numbered per clinic, and the "Lab fees" expenses that marking a case received
-- used to add become payments on that case, so they still count once as an expense.
BEGIN;

-- CreateTable
CREATE TABLE "lab_vendors" (
    "id" SERIAL NOT NULL,
    "license_id" INTEGER NOT NULL DEFAULT missing_license_id(),
    "name" TEXT NOT NULL,
    "contact_person" TEXT,
    "phone" TEXT,
    "address" TEXT,
    "notes" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lab_vendors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lab_vendor_prices" (
    "id" SERIAL NOT NULL,
    "license_id" INTEGER NOT NULL DEFAULT missing_license_id(),
    "vendor_id" INTEGER NOT NULL,
    "work" TEXT NOT NULL,
    "price" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "lab_vendor_prices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lab_case_events" (
    "id" SERIAL NOT NULL,
    "license_id" INTEGER NOT NULL DEFAULT missing_license_id(),
    "case_id" INTEGER NOT NULL,
    "action" TEXT NOT NULL,
    "note" TEXT,
    "amount" DECIMAL(12,2),
    "created_by" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lab_case_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lab_payments" (
    "id" SERIAL NOT NULL,
    "license_id" INTEGER NOT NULL DEFAULT missing_license_id(),
    "vendor_id" INTEGER NOT NULL,
    "chamber_id" INTEGER,
    "date" TIMESTAMP(3) NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "allocated" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "method" TEXT NOT NULL DEFAULT 'Cash',
    "reference" TEXT,
    "note" TEXT,
    "created_by" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reversed_at" TIMESTAMP(3),
    "reversed_by" INTEGER,
    "reverse_reason" TEXT,

    CONSTRAINT "lab_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lab_payment_allocations" (
    "id" SERIAL NOT NULL,
    "license_id" INTEGER NOT NULL DEFAULT missing_license_id(),
    "payment_id" INTEGER NOT NULL,
    "case_id" INTEGER NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lab_payment_allocations_pkey" PRIMARY KEY ("id")
);

-- AlterTable: new columns on lab cases, filled in below
ALTER TABLE "lab_cases" ADD COLUMN "case_no" INTEGER,
ADD COLUMN "vendor_id" INTEGER,
ADD COLUMN "extra_charges" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN "cancel_charge" DECIMAL(12,2),
ADD COLUMN "payable" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN "paid" DECIMAL(12,2) NOT NULL DEFAULT 0;

-- Labs from the names typed into cases (trimmed; same name in different case counts once)
INSERT INTO "lab_vendors" ("license_id", "name", "updated_at")
SELECT DISTINCT ON ("license_id", lower(trim("lab"))) "license_id", trim("lab"), CURRENT_TIMESTAMP
FROM "lab_cases"
WHERE trim("lab") <> ''
ORDER BY "license_id", lower(trim("lab")), "id";

-- A case with an empty lab name gets an "Unknown lab" in its clinic
INSERT INTO "lab_vendors" ("license_id", "name", "updated_at")
SELECT DISTINCT "license_id", 'Unknown lab', CURRENT_TIMESTAMP
FROM "lab_cases" c
WHERE trim(c."lab") = ''
  AND NOT EXISTS (SELECT 1 FROM "lab_vendors" v WHERE v."license_id" = c."license_id" AND v."name" = 'Unknown lab');

UPDATE "lab_cases" c SET "vendor_id" = v."id"
FROM "lab_vendors" v
WHERE v."license_id" = c."license_id"
  AND lower(v."name") = lower(CASE WHEN trim(c."lab") = '' THEN 'Unknown lab' ELSE trim(c."lab") END);

-- Case numbers per clinic, in the order the cases were entered
UPDATE "lab_cases" c SET "case_no" = n.no
FROM (SELECT "id", row_number() OVER (PARTITION BY "license_id" ORDER BY "id") AS no FROM "lab_cases") n
WHERE n."id" = c."id";

-- What each case owes: a cancelled case nothing (no charge was recorded before)
UPDATE "lab_cases" SET "cancel_charge" = 0 WHERE "status" = 'cancelled';
UPDATE "lab_cases" SET "payable" = CASE WHEN "status" = 'cancelled' THEN 0 ELSE "cost" END;

ALTER TABLE "lab_cases" ALTER COLUMN "case_no" SET NOT NULL;
ALTER TABLE "lab_cases" ALTER COLUMN "vendor_id" SET NOT NULL;
ALTER TABLE "lab_cases" DROP COLUMN "lab";

-- Each case starts its history with being sent
INSERT INTO "lab_case_events" ("license_id", "case_id", "action", "created_by", "created_at")
SELECT "license_id", "id", 'sent', "created_by", "created_at" FROM "lab_cases";

-- The old "Lab fees" expenses (reference LAB-<case id>) become payments on their case
DO $$
DECLARE
  e record;
  pay_id integer;
  applied numeric;
BEGIN
  FOR e IN
    SELECT x.*, c."vendor_id", c."id" AS case_id, c."payable" - c."paid" AS owing
    FROM "expenses" x
    JOIN "lab_cases" c ON c."id" = substring(x."reference" FROM '^LAB-(\d+)$')::integer AND c."license_id" = x."license_id"
    WHERE x."reference" ~ '^LAB-\d+$'
    ORDER BY x."id"
  LOOP
    applied := LEAST(e.amount, GREATEST(e.owing, 0));
    INSERT INTO "lab_payments" ("license_id", "vendor_id", "chamber_id", "date", "amount", "allocated", "method", "note", "created_by", "created_at")
    VALUES (e.license_id, e.vendor_id, e.chamber_id, e.date, e.amount, applied, e.payment_method, e.description, e.created_by, e.created_at)
    RETURNING "id" INTO pay_id;
    IF applied > 0 THEN
      INSERT INTO "lab_payment_allocations" ("license_id", "payment_id", "case_id", "amount", "created_at")
      VALUES (e.license_id, pay_id, e.case_id, applied, e.created_at);
      UPDATE "lab_cases" SET "paid" = "paid" + applied WHERE "id" = e.case_id;
    END IF;
    INSERT INTO "lab_case_events" ("license_id", "case_id", "action", "amount", "created_by", "created_at")
    VALUES (e.license_id, e.case_id, 'payment', e.amount, e.created_by, e.created_at);
    DELETE FROM "expenses" WHERE "id" = e.id;
  END LOOP;
END $$;

-- CreateIndex
CREATE UNIQUE INDEX "lab_vendors_license_id_name_key" ON "lab_vendors"("license_id", "name");
CREATE UNIQUE INDEX "lab_vendor_prices_vendor_id_work_key" ON "lab_vendor_prices"("vendor_id", "work");
CREATE INDEX "lab_vendor_prices_license_id_idx" ON "lab_vendor_prices"("license_id");
CREATE INDEX "lab_case_events_case_id_created_at_idx" ON "lab_case_events"("case_id", "created_at");
CREATE INDEX "lab_case_events_license_id_idx" ON "lab_case_events"("license_id");
CREATE INDEX "lab_payments_license_id_idx" ON "lab_payments"("license_id");
CREATE INDEX "lab_payments_vendor_id_date_idx" ON "lab_payments"("vendor_id", "date");
CREATE INDEX "lab_payments_date_idx" ON "lab_payments"("date");
CREATE UNIQUE INDEX "lab_payment_allocations_payment_id_case_id_key" ON "lab_payment_allocations"("payment_id", "case_id");
CREATE INDEX "lab_payment_allocations_case_id_idx" ON "lab_payment_allocations"("case_id");
CREATE INDEX "lab_payment_allocations_license_id_idx" ON "lab_payment_allocations"("license_id");
DROP INDEX "lab_cases_license_id_idx";
CREATE UNIQUE INDEX "lab_cases_license_id_case_no_key" ON "lab_cases"("license_id", "case_no");
CREATE INDEX "lab_cases_vendor_id_sent_date_idx" ON "lab_cases"("vendor_id", "sent_date");

-- AddForeignKey
ALTER TABLE "lab_cases" ADD CONSTRAINT "lab_cases_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "lab_vendors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "lab_vendors" ADD CONSTRAINT "lab_vendors_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "lab_vendor_prices" ADD CONSTRAINT "lab_vendor_prices_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "lab_vendors"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "lab_vendor_prices" ADD CONSTRAINT "lab_vendor_prices_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "lab_case_events" ADD CONSTRAINT "lab_case_events_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "lab_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "lab_case_events" ADD CONSTRAINT "lab_case_events_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "lab_payments" ADD CONSTRAINT "lab_payments_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "lab_vendors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "lab_payments" ADD CONSTRAINT "lab_payments_chamber_id_fkey" FOREIGN KEY ("chamber_id") REFERENCES "chambers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "lab_payments" ADD CONSTRAINT "lab_payments_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "lab_payment_allocations" ADD CONSTRAINT "lab_payment_allocations_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "lab_payments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "lab_payment_allocations" ADD CONSTRAINT "lab_payment_allocations_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "lab_cases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "lab_payment_allocations" ADD CONSTRAINT "lab_payment_allocations_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Rows always point at their own clinic's rows (see 20261203100000_clinic_isolation)
DROP TRIGGER "lab_cases_same_clinic" ON "lab_cases";
CREATE TRIGGER "lab_cases_same_clinic" BEFORE INSERT OR UPDATE ON "lab_cases" FOR EACH ROW EXECUTE FUNCTION same_clinic_check('patient_id', 'patients', 'doctor_id', 'users', 'appointment_id', 'appointments', 'chamber_id', 'chambers', 'vendor_id', 'lab_vendors');
CREATE TRIGGER "lab_vendor_prices_same_clinic" BEFORE INSERT OR UPDATE ON "lab_vendor_prices" FOR EACH ROW EXECUTE FUNCTION same_clinic_check('vendor_id', 'lab_vendors');
CREATE TRIGGER "lab_case_events_same_clinic" BEFORE INSERT OR UPDATE ON "lab_case_events" FOR EACH ROW EXECUTE FUNCTION same_clinic_check('case_id', 'lab_cases', 'created_by', 'users');
CREATE TRIGGER "lab_payments_same_clinic" BEFORE INSERT OR UPDATE ON "lab_payments" FOR EACH ROW EXECUTE FUNCTION same_clinic_check('vendor_id', 'lab_vendors', 'chamber_id', 'chambers', 'created_by', 'users');
CREATE TRIGGER "lab_payment_allocations_same_clinic" BEFORE INSERT OR UPDATE ON "lab_payment_allocations" FOR EACH ROW EXECUTE FUNCTION same_clinic_check('payment_id', 'lab_payments', 'case_id', 'lab_cases');

COMMIT;
