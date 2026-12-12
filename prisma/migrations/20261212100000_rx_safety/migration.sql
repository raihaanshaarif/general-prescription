-- Prescription safety: warnings by medical condition (shared lists, imported by the super admin),
-- pregnancy or breastfeeding on the patient, and the local anaesthetic given at a visit.
BEGIN;

CREATE TABLE "condition_rules" (
    "id" SERIAL NOT NULL,
    "condition" TEXT NOT NULL,
    "keywords" TEXT NOT NULL,
    "group" TEXT NOT NULL,
    "severity" TEXT NOT NULL,
    "effect" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    CONSTRAINT "condition_rules_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "condition_rules_severity_check" CHECK ("severity" IN ('serious', 'caution'))
);
CREATE UNIQUE INDEX "condition_rules_condition_group_key" ON "condition_rules"("condition", "group");

ALTER TABLE "patients" ADD COLUMN "pregnancy_status" TEXT;
ALTER TABLE "patients" ADD COLUMN "pregnancy_noted_at" TIMESTAMP(3);
ALTER TABLE "patients" ADD CONSTRAINT "patients_pregnancy_status_check" CHECK ("pregnancy_status" IS NULL OR "pregnancy_status" IN ('pregnant', 'breastfeeding'));

ALTER TABLE "prescriptions" ADD COLUMN "anaesthetic" JSONB;

COMMIT;
