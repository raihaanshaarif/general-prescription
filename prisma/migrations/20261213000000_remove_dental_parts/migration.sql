-- DropForeignKey
ALTER TABLE "lab_case_events" DROP CONSTRAINT "lab_case_events_case_id_fkey";

-- DropForeignKey
ALTER TABLE "lab_case_events" DROP CONSTRAINT "lab_case_events_license_id_fkey";

-- DropForeignKey
ALTER TABLE "lab_cases" DROP CONSTRAINT "lab_cases_appointment_id_fkey";

-- DropForeignKey
ALTER TABLE "lab_cases" DROP CONSTRAINT "lab_cases_chamber_id_fkey";

-- DropForeignKey
ALTER TABLE "lab_cases" DROP CONSTRAINT "lab_cases_doctor_id_fkey";

-- DropForeignKey
ALTER TABLE "lab_cases" DROP CONSTRAINT "lab_cases_license_id_fkey";

-- DropForeignKey
ALTER TABLE "lab_cases" DROP CONSTRAINT "lab_cases_patient_id_fkey";

-- DropForeignKey
ALTER TABLE "lab_cases" DROP CONSTRAINT "lab_cases_vendor_id_fkey";

-- DropForeignKey
ALTER TABLE "lab_payment_allocations" DROP CONSTRAINT "lab_payment_allocations_case_id_fkey";

-- DropForeignKey
ALTER TABLE "lab_payment_allocations" DROP CONSTRAINT "lab_payment_allocations_license_id_fkey";

-- DropForeignKey
ALTER TABLE "lab_payment_allocations" DROP CONSTRAINT "lab_payment_allocations_payment_id_fkey";

-- DropForeignKey
ALTER TABLE "lab_payments" DROP CONSTRAINT "lab_payments_chamber_id_fkey";

-- DropForeignKey
ALTER TABLE "lab_payments" DROP CONSTRAINT "lab_payments_license_id_fkey";

-- DropForeignKey
ALTER TABLE "lab_payments" DROP CONSTRAINT "lab_payments_vendor_id_fkey";

-- DropForeignKey
ALTER TABLE "lab_vendor_prices" DROP CONSTRAINT "lab_vendor_prices_license_id_fkey";

-- DropForeignKey
ALTER TABLE "lab_vendor_prices" DROP CONSTRAINT "lab_vendor_prices_vendor_id_fkey";

-- DropForeignKey
ALTER TABLE "lab_vendors" DROP CONSTRAINT "lab_vendors_license_id_fkey";

-- AlterTable
ALTER TABLE "bills" DROP COLUMN "treatment_teeth";

-- AlterTable
ALTER TABLE "investigations" DROP COLUMN "tooth_mode";

-- AlterTable
ALTER TABLE "prescriptions" DROP COLUMN "dental_history",
DROP COLUMN "plan_records",
DROP COLUMN "teeth_drawing",
DROP COLUMN "teeth_type",
DROP COLUMN "treatment_plans";

-- AlterTable
ALTER TABLE "settings" ALTER COLUMN "company_name" SET DEFAULT 'Medical Clinic';

-- DropTable
DROP TABLE "dental_history";

-- DropTable
DROP TABLE "lab_case_events";

-- DropTable
DROP TABLE "lab_cases";

-- DropTable
DROP TABLE "lab_payment_allocations";

-- DropTable
DROP TABLE "lab_payments";

-- DropTable
DROP TABLE "lab_vendor_prices";

-- DropTable
DROP TABLE "lab_vendors";

-- DropTable
DROP TABLE "treatment_plan_records_sets";

-- DropTable
DROP TABLE "treatment_plans";


-- Prescriptions are English only: drop the Bangla dose, meal, duration and advice rows
DELETE FROM "medicine_dosages" WHERE "language" = 'bn';
DELETE FROM "medicine_meals" WHERE "language" = 'bn';
DELETE FROM "medicine_durations" WHERE "language" = 'bn';
DELETE FROM "suggestions" WHERE "language" = 'bn';
UPDATE "users" SET "rx_language" = 'en' WHERE "rx_language" = 'bn';
