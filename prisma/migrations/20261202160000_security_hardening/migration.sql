-- Sessions issued before this time are rejected; forced password change flag.
ALTER TABLE "users" ADD COLUMN "sessions_valid_after" TIMESTAMP(3);
ALTER TABLE "users" ADD COLUMN "must_change_password" BOOLEAN NOT NULL DEFAULT false;

-- Change history for prescriptions, bills and payments.
CREATE TABLE "record_versions" (
    "id" SERIAL NOT NULL,
    "entity" TEXT NOT NULL,
    "entity_id" INTEGER NOT NULL,
    "patient_id" INTEGER,
    "user_id" INTEGER,
    "action" TEXT NOT NULL,
    "before" JSONB,
    "after" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "record_versions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "record_versions_entity_entity_id_created_at_idx" ON "record_versions"("entity", "entity_id", "created_at");
CREATE INDEX "record_versions_patient_id_created_at_idx" ON "record_versions"("patient_id", "created_at");
