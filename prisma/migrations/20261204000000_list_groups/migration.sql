-- Groups (categories) for the lists behind the prescription editor, and "On examination"
-- findings as a shared list the super admin keeps (they were fixed in the code before).
BEGIN;

ALTER TABLE "chief_complaints" ADD COLUMN "category" TEXT;
ALTER TABLE "systemic_alerts" ADD COLUMN "category" TEXT;
ALTER TABLE "dental_history" ADD COLUMN "category" TEXT;
ALTER TABLE "investigations" ADD COLUMN "category" TEXT;

CREATE TABLE "examination_findings" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT,

    CONSTRAINT "examination_findings_pkey" PRIMARY KEY ("id")
);

-- The findings the editor offered until now
INSERT INTO "examination_findings" ("name") VALUES
  ('Deep carious lesion'),
  ('Tender on percussion (TOP)'),
  ('Mobility Grade I'),
  ('Mobility Grade II'),
  ('Mobility Grade III'),
  ('Gingival swelling'),
  ('Extraoral swelling'),
  ('Pus discharge'),
  ('Sinus tract'),
  ('Bleeding on probing'),
  ('Calculus present'),
  ('Periodontal pocket'),
  ('Gingival recession'),
  ('Fractured tooth'),
  ('Impacted tooth'),
  ('Root stump'),
  ('Restricted mouth opening'),
  ('Lymphadenopathy'),
  ('Ulcer');

COMMIT;
