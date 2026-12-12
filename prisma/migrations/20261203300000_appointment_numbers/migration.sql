-- Appointment numbers count within each clinic (APPN-1, APPN-2 ...), like patient numbers.
-- Existing appointments keep their current number. All or nothing.
BEGIN;

ALTER TABLE "appointments" ADD COLUMN "appointment_no" INTEGER;
UPDATE "appointments" SET "appointment_no" = "id";
ALTER TABLE "appointments" ALTER COLUMN "appointment_no" SET NOT NULL;

-- The unique index starts with license_id, so it also serves lookups by clinic
DROP INDEX "appointments_license_id_idx";
CREATE UNIQUE INDEX "appointments_license_id_appointment_no_key" ON "appointments"("license_id", "appointment_no");

COMMIT;
