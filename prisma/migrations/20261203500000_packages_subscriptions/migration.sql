-- Packages the super admin sells, subscriptions (a package applied to a clinic for a period),
-- a patient limit and per-package features on each clinic, and platform settings (grace days).
-- Every existing clinic gets a "legacy" subscription recording the terms it has today; nothing
-- about how it works changes.
BEGIN;

ALTER TABLE "licenses" ADD COLUMN "max_patients" INTEGER,
ADD COLUMN "features" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "all_features" BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE "packages" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "price" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "duration_unit" TEXT NOT NULL DEFAULT 'months',
    "duration_value" INTEGER,
    "max_chambers" INTEGER,
    "max_users" INTEGER,
    "max_patients" INTEGER,
    "all_features" BOOLEAN NOT NULL DEFAULT true,
    "features" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "is_trial" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "packages_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "subscriptions" (
    "id" SERIAL NOT NULL,
    "license_id" INTEGER NOT NULL,
    "package_id" INTEGER,
    "package_name" TEXT NOT NULL,
    "price" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "start_date" TIMESTAMP(3) NOT NULL,
    "end_date" TIMESTAMP(3),
    "max_chambers" INTEGER,
    "max_users" INTEGER,
    "max_patients" INTEGER,
    "all_features" BOOLEAN NOT NULL DEFAULT true,
    "features" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "kind" TEXT NOT NULL DEFAULT 'new',
    "note" TEXT,
    "created_by" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "platform_settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "grace_days" INTEGER NOT NULL DEFAULT 7,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "platform_settings_pkey" PRIMARY KEY ("id")
);
INSERT INTO "platform_settings" ("id", "grace_days", "updated_at") VALUES (1, 7, CURRENT_TIMESTAMP);

-- What each clinic has today, as its first subscription
INSERT INTO "subscriptions" ("license_id", "package_name", "start_date", "end_date", "max_chambers", "max_users", "kind", "note")
SELECT "id", "plan", "start_date", "expiry_date", "max_chambers", "max_users", 'legacy', 'Terms before packages existed'
FROM "licenses";

CREATE UNIQUE INDEX "packages_name_key" ON "packages"("name");
CREATE INDEX "subscriptions_license_id_start_date_idx" ON "subscriptions"("license_id", "start_date");
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_license_id_fkey" FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_package_id_fkey" FOREIGN KEY ("package_id") REFERENCES "packages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

COMMIT;
