-- The medicine database: the imported file's 21 columns as they are, shared by every clinic,
-- and a record of each import.
BEGIN;

CREATE TABLE "drug_brands" (
    "id" SERIAL NOT NULL,
    "import_id" INTEGER NOT NULL,
    "brand_name" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "generic_name" TEXT NOT NULL,
    "strength" TEXT NOT NULL DEFAULT '',
    "dosage_form" TEXT NOT NULL DEFAULT '',
    "manufacturer" TEXT NOT NULL DEFAULT '',
    "price_bdt" TEXT NOT NULL DEFAULT '',
    "pack_size" TEXT NOT NULL DEFAULT '',
    "indications" TEXT NOT NULL DEFAULT '',
    "adult_dose" TEXT NOT NULL DEFAULT '',
    "child_dose" TEXT NOT NULL DEFAULT '',
    "renal_dose" TEXT NOT NULL DEFAULT '',
    "administration" TEXT NOT NULL DEFAULT '',
    "contra_indications" TEXT NOT NULL DEFAULT '',
    "precautions" TEXT NOT NULL DEFAULT '',
    "pregnancy_lactation" TEXT NOT NULL DEFAULT '',
    "interactions" TEXT NOT NULL DEFAULT '',
    "adverse_effects" TEXT NOT NULL DEFAULT '',
    "mechanism_of_action" TEXT NOT NULL DEFAULT '',
    "note" TEXT NOT NULL DEFAULT '',
    "available_as" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "drug_brands_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "drug_imports" (
    "id" SERIAL NOT NULL,
    "file_name" TEXT,
    "status" TEXT NOT NULL DEFAULT 'uploading',
    "row_count" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "created_by" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMP(3),

    CONSTRAINT "drug_imports_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "drug_brands_import_id_idx" ON "drug_brands"("import_id");
-- For search as the doctor types (start of a brand or generic name) and "same generic"
CREATE INDEX "drug_brands_brand_search_idx" ON "drug_brands"(lower("brand_name") text_pattern_ops);
CREATE INDEX "drug_brands_generic_search_idx" ON "drug_brands"(lower("generic_name") text_pattern_ops);

COMMIT;
