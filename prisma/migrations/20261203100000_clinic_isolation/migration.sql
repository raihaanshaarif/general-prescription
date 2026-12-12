-- Multi-clinic licenses, stage 2: the database itself keeps each clinic's rows apart.
-- All or nothing: if any step fails, the database is left exactly as it was.
BEGIN;

-- 1. A row written without saying which clinic it belongs to is refused (no more "license 1 by default").
CREATE FUNCTION missing_license_id() RETURNS integer LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'license_id is required: every clinic row must say which clinic it belongs to'
    USING ERRCODE = 'not_null_violation';
END $$;

ALTER TABLE "users" ALTER COLUMN "license_id" SET DEFAULT missing_license_id();
ALTER TABLE "chambers" ALTER COLUMN "license_id" SET DEFAULT missing_license_id();
ALTER TABLE "doctor_chambers" ALTER COLUMN "license_id" SET DEFAULT missing_license_id();
ALTER TABLE "staff_chambers" ALTER COLUMN "license_id" SET DEFAULT missing_license_id();
ALTER TABLE "patients" ALTER COLUMN "license_id" SET DEFAULT missing_license_id();
ALTER TABLE "appointments" ALTER COLUMN "license_id" SET DEFAULT missing_license_id();
ALTER TABLE "appointment_logs" ALTER COLUMN "license_id" SET DEFAULT missing_license_id();
ALTER TABLE "prescriptions" ALTER COLUMN "license_id" SET DEFAULT missing_license_id();
ALTER TABLE "prescription_shares" ALTER COLUMN "license_id" SET DEFAULT missing_license_id();
ALTER TABLE "prescription_templates" ALTER COLUMN "license_id" SET DEFAULT missing_license_id();
ALTER TABLE "patient_ledgers" ALTER COLUMN "license_id" SET DEFAULT missing_license_id();
ALTER TABLE "bills" ALTER COLUMN "license_id" SET DEFAULT missing_license_id();
ALTER TABLE "payment_transactions" ALTER COLUMN "license_id" SET DEFAULT missing_license_id();
ALTER TABLE "bill_adjustments" ALTER COLUMN "license_id" SET DEFAULT missing_license_id();
ALTER TABLE "write_offs" ALTER COLUMN "license_id" SET DEFAULT missing_license_id();
ALTER TABLE "ledger_audits" ALTER COLUMN "license_id" SET DEFAULT missing_license_id();
ALTER TABLE "inventory_categories" ALTER COLUMN "license_id" SET DEFAULT missing_license_id();
ALTER TABLE "inventory_stores" ALTER COLUMN "license_id" SET DEFAULT missing_license_id();
ALTER TABLE "inventory_suppliers" ALTER COLUMN "license_id" SET DEFAULT missing_license_id();
ALTER TABLE "inventory_items" ALTER COLUMN "license_id" SET DEFAULT missing_license_id();
ALTER TABLE "stock_issued" ALTER COLUMN "license_id" SET DEFAULT missing_license_id();
ALTER TABLE "expenses" ALTER COLUMN "license_id" SET DEFAULT missing_license_id();
ALTER TABLE "lab_cases" ALTER COLUMN "license_id" SET DEFAULT missing_license_id();
ALTER TABLE "audit_logs" ALTER COLUMN "license_id" SET DEFAULT missing_license_id();
ALTER TABLE "record_versions" ALTER COLUMN "license_id" SET DEFAULT missing_license_id();
ALTER TABLE "settings" ALTER COLUMN "license_id" SET DEFAULT missing_license_id();

-- 2. A row may only point at rows of its own clinic: a bill at the clinic's own patient, an
--    appointment at the clinic's own doctor and chamber, and so on. Arguments are pairs of
--    (column, table it points at). On update only changed columns are checked, so rows written
--    before this check existed keep working.
CREATE FUNCTION same_clinic_check() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  i integer;
  col text;
  parent text;
  ref_id integer;
  ref_license integer;
  unchanged boolean;
BEGIN
  FOR i IN 0 .. (TG_NARGS / 2) - 1 LOOP
    col := TG_ARGV[i * 2];
    parent := TG_ARGV[i * 2 + 1];
    IF TG_OP = 'UPDATE' THEN
      EXECUTE format('SELECT ($1).%I IS NOT DISTINCT FROM ($2).%I', col, col) INTO unchanged USING NEW, OLD;
      IF unchanged AND NEW.license_id IS NOT DISTINCT FROM OLD.license_id THEN
        CONTINUE;
      END IF;
    END IF;
    EXECUTE format('SELECT ($1).%I', col) INTO ref_id USING NEW;
    IF ref_id IS NOT NULL THEN
      EXECUTE format('SELECT license_id FROM %I WHERE id = $1', parent) INTO ref_license USING ref_id;
      IF ref_license IS DISTINCT FROM NEW.license_id THEN
        RAISE EXCEPTION '%.% = % belongs to another clinic', TG_TABLE_NAME, col, ref_id
          USING ERRCODE = 'foreign_key_violation';
      END IF;
    END IF;
  END LOOP;
  RETURN NEW;
END $$;

CREATE TRIGGER "users_same_clinic" BEFORE INSERT OR UPDATE ON "users" FOR EACH ROW EXECUTE FUNCTION same_clinic_check('doctor_id', 'users');
CREATE TRIGGER "chambers_same_clinic" BEFORE INSERT OR UPDATE ON "chambers" FOR EACH ROW EXECUTE FUNCTION same_clinic_check('owner_id', 'users');
CREATE TRIGGER "doctor_chambers_same_clinic" BEFORE INSERT OR UPDATE ON "doctor_chambers" FOR EACH ROW EXECUTE FUNCTION same_clinic_check('doctor_id', 'users', 'chamber_id', 'chambers');
CREATE TRIGGER "staff_chambers_same_clinic" BEFORE INSERT OR UPDATE ON "staff_chambers" FOR EACH ROW EXECUTE FUNCTION same_clinic_check('staff_id', 'users', 'chamber_id', 'chambers');
CREATE TRIGGER "patients_same_clinic" BEFORE INSERT OR UPDATE ON "patients" FOR EACH ROW EXECUTE FUNCTION same_clinic_check('created_by', 'users');
CREATE TRIGGER "appointments_same_clinic" BEFORE INSERT OR UPDATE ON "appointments" FOR EACH ROW EXECUTE FUNCTION same_clinic_check('patient_id', 'patients', 'doctor_id', 'users', 'chamber_id', 'chambers');
CREATE TRIGGER "appointment_logs_same_clinic" BEFORE INSERT OR UPDATE ON "appointment_logs" FOR EACH ROW EXECUTE FUNCTION same_clinic_check('appointment_id', 'appointments');
CREATE TRIGGER "prescriptions_same_clinic" BEFORE INSERT OR UPDATE ON "prescriptions" FOR EACH ROW EXECUTE FUNCTION same_clinic_check('appointment_id', 'appointments');
CREATE TRIGGER "prescription_shares_same_clinic" BEFORE INSERT OR UPDATE ON "prescription_shares" FOR EACH ROW EXECUTE FUNCTION same_clinic_check('appointment_id', 'appointments');
CREATE TRIGGER "prescription_templates_same_clinic" BEFORE INSERT OR UPDATE ON "prescription_templates" FOR EACH ROW EXECUTE FUNCTION same_clinic_check('created_by', 'users');
CREATE TRIGGER "patient_ledgers_same_clinic" BEFORE INSERT OR UPDATE ON "patient_ledgers" FOR EACH ROW EXECUTE FUNCTION same_clinic_check('patient_id', 'patients');
CREATE TRIGGER "bills_same_clinic" BEFORE INSERT OR UPDATE ON "bills" FOR EACH ROW EXECUTE FUNCTION same_clinic_check('patient_id', 'patients', 'ledger_id', 'patient_ledgers', 'appointment_id', 'appointments');
CREATE TRIGGER "payment_transactions_same_clinic" BEFORE INSERT OR UPDATE ON "payment_transactions" FOR EACH ROW EXECUTE FUNCTION same_clinic_check('bill_id', 'bills', 'patient_id', 'patients', 'ledger_id', 'patient_ledgers');
CREATE TRIGGER "bill_adjustments_same_clinic" BEFORE INSERT OR UPDATE ON "bill_adjustments" FOR EACH ROW EXECUTE FUNCTION same_clinic_check('bill_id', 'bills', 'ledger_id', 'patient_ledgers', 'patient_id', 'patients');
CREATE TRIGGER "write_offs_same_clinic" BEFORE INSERT OR UPDATE ON "write_offs" FOR EACH ROW EXECUTE FUNCTION same_clinic_check('ledger_id', 'patient_ledgers', 'patient_id', 'patients');
CREATE TRIGGER "ledger_audits_same_clinic" BEFORE INSERT OR UPDATE ON "ledger_audits" FOR EACH ROW EXECUTE FUNCTION same_clinic_check('ledger_id', 'patient_ledgers');
CREATE TRIGGER "inventory_items_same_clinic" BEFORE INSERT OR UPDATE ON "inventory_items" FOR EACH ROW EXECUTE FUNCTION same_clinic_check('chamber_id', 'chambers', 'category_id', 'inventory_categories', 'store_id', 'inventory_stores', 'supplier_id', 'inventory_suppliers');
CREATE TRIGGER "stock_issued_same_clinic" BEFORE INSERT OR UPDATE ON "stock_issued" FOR EACH ROW EXECUTE FUNCTION same_clinic_check('item_id', 'inventory_items', 'chamber_id', 'chambers');
CREATE TRIGGER "expenses_same_clinic" BEFORE INSERT OR UPDATE ON "expenses" FOR EACH ROW EXECUTE FUNCTION same_clinic_check('chamber_id', 'chambers');
CREATE TRIGGER "lab_cases_same_clinic" BEFORE INSERT OR UPDATE ON "lab_cases" FOR EACH ROW EXECUTE FUNCTION same_clinic_check('patient_id', 'patients', 'doctor_id', 'users', 'appointment_id', 'appointments', 'chamber_id', 'chambers');

COMMIT;
