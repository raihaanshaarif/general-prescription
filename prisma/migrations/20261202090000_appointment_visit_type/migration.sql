-- Why the patient is coming: new | follow_up | report
ALTER TABLE "appointments" ADD COLUMN "visit_type" TEXT NOT NULL DEFAULT 'new';

-- Existing appointments: a patient's first visit stays "new", later ones become follow-ups
UPDATE "appointments" a
SET "visit_type" = 'follow_up'
WHERE EXISTS (
  SELECT 1 FROM "appointments" b
  WHERE b."patient_id" = a."patient_id" AND b."datetime" < a."datetime"
);
