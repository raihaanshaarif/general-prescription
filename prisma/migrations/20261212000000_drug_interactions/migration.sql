-- Drug interaction checking: the reviewed lists (shared by every clinic, imported by the super admin)
-- and what each patient already takes or is allergic to.
BEGIN;

CREATE TABLE "drug_group_members" (
    "id" SERIAL NOT NULL,
    "group" TEXT NOT NULL,
    "group_name" TEXT NOT NULL,
    "ingredient" TEXT NOT NULL,
    CONSTRAINT "drug_group_members_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "drug_group_members_group_ingredient_key" ON "drug_group_members"("group", "ingredient");

CREATE TABLE "interaction_rules" (
    "id" SERIAL NOT NULL,
    "group_a" TEXT NOT NULL,
    "group_b" TEXT NOT NULL,
    "severity" TEXT NOT NULL,
    "effect" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    CONSTRAINT "interaction_rules_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "interaction_rules_severity_check" CHECK ("severity" IN ('serious', 'caution'))
);
CREATE UNIQUE INDEX "interaction_rules_group_a_group_b_key" ON "interaction_rules"("group_a", "group_b");

CREATE TABLE "interaction_imports" (
    "id" SERIAL NOT NULL,
    "group_rows" INTEGER NOT NULL DEFAULT 0,
    "rule_rows" INTEGER NOT NULL DEFAULT 0,
    "created_by" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "interaction_imports_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "patients" ADD COLUMN "current_medicines" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "patients" ADD COLUMN "drug_allergies" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

COMMIT;
