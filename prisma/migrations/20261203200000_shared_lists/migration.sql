-- Multi-clinic licenses, stage 3: shared lists with each clinic's own additions.
-- All or nothing: if any step fails, the database is left exactly as it was.
BEGIN;

-- Medicines: the existing list becomes the shared list (license_id empty); a clinic's own
-- private medicines carry its license_id.
ALTER TABLE "medicines" ADD COLUMN "license_id" INTEGER;
CREATE INDEX "medicines_license_id_idx" ON "medicines"("license_id");
ALTER TABLE "medicines" ADD CONSTRAINT "medicines_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Advice: the existing list becomes the shared defaults. license_id alone: the clinic's own advice
-- for all its doctors; license_id and doctor_id: one doctor's own advice.
ALTER TABLE "suggestions" ADD COLUMN "license_id" INTEGER;
ALTER TABLE "suggestions" ADD COLUMN "doctor_id" INTEGER;
CREATE INDEX "suggestions_license_id_idx" ON "suggestions"("license_id");
ALTER TABLE "suggestions" ADD CONSTRAINT "suggestions_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "suggestions" ADD CONSTRAINT "suggestions_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- A doctor's own advice belongs to that doctor's clinic
ALTER TABLE "suggestions" ADD CONSTRAINT "suggestions_doctor_has_clinic" CHECK ("doctor_id" IS NULL OR "license_id" IS NOT NULL);
CREATE TRIGGER "suggestions_same_clinic" BEFORE INSERT OR UPDATE ON "suggestions" FOR EACH ROW EXECUTE FUNCTION same_clinic_check('doctor_id', 'users');

-- Investigation prices and "done in the chamber" become per clinic
CREATE TABLE "investigation_prices" (
    "id" SERIAL NOT NULL,
    "license_id" INTEGER NOT NULL DEFAULT missing_license_id(),
    "investigation_id" INTEGER NOT NULL,
    "in_chamber" BOOLEAN NOT NULL DEFAULT false,
    "price" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "investigation_prices_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "investigation_prices_license_id_investigation_id_key" ON "investigation_prices"("license_id", "investigation_id");
ALTER TABLE "investigation_prices" ADD CONSTRAINT "investigation_prices_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "investigation_prices" ADD CONSTRAINT "investigation_prices_investigation_id_fkey" FOREIGN KEY ("investigation_id") REFERENCES "investigations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The existing clinic (license 1) keeps the prices and in-chamber tests it set
INSERT INTO "investigation_prices" ("license_id", "investigation_id", "in_chamber", "price", "updated_at")
SELECT 1, "id", "in_chamber", "price", CURRENT_TIMESTAMP
FROM "investigations"
WHERE "in_chamber" OR "price" > 0;

ALTER TABLE "investigations" DROP COLUMN "in_chamber";
ALTER TABLE "investigations" DROP COLUMN "price";

COMMIT;
