-- Multi-clinic licenses, stage 1.
-- Every clinic's data gets a license_id. The existing clinic becomes license 1 and keeps all its
-- data, numbers and settings unchanged. license_id defaults to 1 for now so the app keeps working
-- before every insert passes it; the defaults are removed once it does.

-- All or nothing: if any step fails, the database is left exactly as it was.
BEGIN;

-- Settings becomes one row per clinic. The app only ever used one row; stop rather than guess if there are more.
DO $$
BEGIN
  IF (SELECT count(*) FROM "settings") > 1 THEN
    RAISE EXCEPTION 'settings has more than one row; keep only the one the clinic uses before running this migration';
  END IF;
END $$;

-- CreateTable
CREATE TABLE "licenses" (
    "id" SERIAL NOT NULL,
    "clinic_name" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "plan" TEXT NOT NULL DEFAULT 'trial',
    "start_date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiry_date" TIMESTAMP(3),
    "max_users" INTEGER,
    "max_chambers" INTEGER,
    "disabled_message" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "licenses_pkey" PRIMARY KEY ("id")
);

-- License 1 is the existing clinic: the app license row the app used (id 1), named after the clinic.
-- With no such row the app ran as active with no expiry, so license 1 starts that way.
INSERT INTO "licenses" ("id", "clinic_name", "is_active", "plan", "start_date", "expiry_date", "max_users", "max_chambers", "disabled_message", "updated_at")
SELECT 1,
       COALESCE((SELECT "company_name" FROM "settings" ORDER BY "id" LIMIT 1), 'Dental Clinic'),
       a."is_active", a."plan", a."start_date", a."expiry_date", a."max_users", a."max_chambers", a."disabled_message", CURRENT_TIMESTAMP
FROM "app_license" a
WHERE a."id" = 1;

INSERT INTO "licenses" ("id", "clinic_name", "is_active", "plan", "expiry_date", "updated_at")
SELECT 1, COALESCE((SELECT "company_name" FROM "settings" ORDER BY "id" LIMIT 1), 'Dental Clinic'), true, 'trial', NULL, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "licenses");

SELECT setval(pg_get_serial_sequence('"licenses"', 'id'), (SELECT max("id") FROM "licenses"));

-- DropTable
DROP TABLE "app_license";

-- AddColumn: every existing row belongs to license 1
ALTER TABLE "users" ADD COLUMN "license_id" INTEGER DEFAULT 1;
ALTER TABLE "chambers" ADD COLUMN "license_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "doctor_chambers" ADD COLUMN "license_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "staff_chambers" ADD COLUMN "license_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "patients" ADD COLUMN "license_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "appointments" ADD COLUMN "license_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "appointment_logs" ADD COLUMN "license_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "prescriptions" ADD COLUMN "license_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "prescription_shares" ADD COLUMN "license_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "prescription_templates" ADD COLUMN "license_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "patient_ledgers" ADD COLUMN "license_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "bills" ADD COLUMN "license_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "payment_transactions" ADD COLUMN "license_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "bill_adjustments" ADD COLUMN "license_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "write_offs" ADD COLUMN "license_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "ledger_audits" ADD COLUMN "license_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "inventory_categories" ADD COLUMN "license_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "inventory_stores" ADD COLUMN "license_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "inventory_suppliers" ADD COLUMN "license_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "inventory_items" ADD COLUMN "license_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "stock_issued" ADD COLUMN "license_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "expenses" ADD COLUMN "license_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "lab_cases" ADD COLUMN "license_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "audit_logs" ADD COLUMN "license_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "record_versions" ADD COLUMN "license_id" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "settings" ADD COLUMN "license_id" INTEGER NOT NULL DEFAULT 1;

-- The super admin belongs to no clinic
UPDATE "users" SET "license_id" = NULL WHERE "user_type" = 'superadmin';

-- Time zone is app-wide now (all clinics are in Bangladesh)
ALTER TABLE "settings" DROP COLUMN "timezone";

-- Patient numbers count within each clinic. Existing patients keep their current number.
ALTER TABLE "patients" ADD COLUMN "patient_no" INTEGER;
UPDATE "patients" SET "patient_no" = "id";
ALTER TABLE "patients" ALTER COLUMN "patient_no" SET NOT NULL;

-- Bill, receipt, adjustment and write-off numbers are unique within a clinic, not across all clinics
DROP INDEX "bills_bill_number_key";
DROP INDEX "payment_transactions_receipt_number_key";
DROP INDEX "bill_adjustments_adjustment_number_key";
DROP INDEX "write_offs_write_off_number_key";

-- CreateIndex
CREATE UNIQUE INDEX "bills_license_id_bill_number_key" ON "bills"("license_id", "bill_number");
CREATE UNIQUE INDEX "payment_transactions_license_id_receipt_number_key" ON "payment_transactions"("license_id", "receipt_number");
CREATE UNIQUE INDEX "bill_adjustments_license_id_adjustment_number_key" ON "bill_adjustments"("license_id", "adjustment_number");
CREATE UNIQUE INDEX "write_offs_license_id_write_off_number_key" ON "write_offs"("license_id", "write_off_number");
CREATE UNIQUE INDEX "patients_license_id_patient_no_key" ON "patients"("license_id", "patient_no");
CREATE UNIQUE INDEX "settings_license_id_key" ON "settings"("license_id");
CREATE INDEX "users_license_id_idx" ON "users"("license_id");
CREATE INDEX "chambers_license_id_idx" ON "chambers"("license_id");
CREATE INDEX "doctor_chambers_license_id_idx" ON "doctor_chambers"("license_id");
CREATE INDEX "staff_chambers_license_id_idx" ON "staff_chambers"("license_id");
CREATE INDEX "appointments_license_id_idx" ON "appointments"("license_id");
CREATE INDEX "appointment_logs_license_id_idx" ON "appointment_logs"("license_id");
CREATE INDEX "prescriptions_license_id_idx" ON "prescriptions"("license_id");
CREATE INDEX "prescription_shares_license_id_idx" ON "prescription_shares"("license_id");
CREATE INDEX "prescription_templates_license_id_idx" ON "prescription_templates"("license_id");
CREATE INDEX "patient_ledgers_license_id_idx" ON "patient_ledgers"("license_id");
CREATE INDEX "ledger_audits_license_id_idx" ON "ledger_audits"("license_id");
CREATE INDEX "inventory_categories_license_id_idx" ON "inventory_categories"("license_id");
CREATE INDEX "inventory_stores_license_id_idx" ON "inventory_stores"("license_id");
CREATE INDEX "inventory_suppliers_license_id_idx" ON "inventory_suppliers"("license_id");
CREATE INDEX "inventory_items_license_id_idx" ON "inventory_items"("license_id");
CREATE INDEX "stock_issued_license_id_idx" ON "stock_issued"("license_id");
CREATE INDEX "expenses_license_id_idx" ON "expenses"("license_id");
CREATE INDEX "lab_cases_license_id_idx" ON "lab_cases"("license_id");
CREATE INDEX "audit_logs_license_id_idx" ON "audit_logs"("license_id");
CREATE INDEX "record_versions_license_id_idx" ON "record_versions"("license_id");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "chambers" ADD CONSTRAINT "chambers_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "doctor_chambers" ADD CONSTRAINT "doctor_chambers_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "staff_chambers" ADD CONSTRAINT "staff_chambers_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "patients" ADD CONSTRAINT "patients_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "appointment_logs" ADD CONSTRAINT "appointment_logs_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "prescriptions" ADD CONSTRAINT "prescriptions_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "prescription_shares" ADD CONSTRAINT "prescription_shares_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "prescription_templates" ADD CONSTRAINT "prescription_templates_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "patient_ledgers" ADD CONSTRAINT "patient_ledgers_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "bills" ADD CONSTRAINT "bills_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "bill_adjustments" ADD CONSTRAINT "bill_adjustments_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "write_offs" ADD CONSTRAINT "write_offs_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ledger_audits" ADD CONSTRAINT "ledger_audits_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_categories" ADD CONSTRAINT "inventory_categories_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_stores" ADD CONSTRAINT "inventory_stores_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_suppliers" ADD CONSTRAINT "inventory_suppliers_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_items" ADD CONSTRAINT "inventory_items_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "stock_issued" ADD CONSTRAINT "stock_issued_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "lab_cases" ADD CONSTRAINT "lab_cases_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "record_versions" ADD CONSTRAINT "record_versions_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "settings" ADD CONSTRAINT "settings_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
