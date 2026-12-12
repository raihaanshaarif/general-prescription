-- Super admin staff roles and two-factor sign-in, the platform's notes about clinics, and
-- announcements shown to clinics.
BEGIN;

ALTER TABLE "users" ADD COLUMN "platform_role" TEXT,
ADD COLUMN "totp_secret" TEXT,
ADD COLUMN "totp_enabled" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "clinic_notes" (
    "id" SERIAL NOT NULL,
    "license_id" INTEGER NOT NULL,
    "body" TEXT NOT NULL,
    "created_by" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "clinic_notes_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "announcements" (
    "id" SERIAL NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT,
    "level" TEXT NOT NULL DEFAULT 'info',
    "license_ids" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "starts_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ends_at" TIMESTAMP(3),
    "created_by" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "announcements_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "clinic_notes_license_id_created_at_idx" ON "clinic_notes"("license_id", "created_at");
CREATE INDEX "announcements_starts_at_idx" ON "announcements"("starts_at");

COMMIT;
