-- Support access: a hidden support login per clinic, support sessions, and the platform's own
-- audit log (never shown to clinics).
BEGIN;

ALTER TABLE "users" ADD COLUMN "is_support" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "support_sessions" (
    "id" SERIAL NOT NULL,
    "super_admin_id" INTEGER NOT NULL,
    "license_id" INTEGER NOT NULL,
    "can_write" BOOLEAN NOT NULL DEFAULT false,
    "reason" TEXT,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ends_at" TIMESTAMP(3) NOT NULL,
    "ended_at" TIMESTAMP(3),

    CONSTRAINT "support_sessions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "platform_audit_logs" (
    "id" SERIAL NOT NULL,
    "super_admin_id" INTEGER,
    "license_id" INTEGER,
    "session_id" INTEGER,
    "action" TEXT NOT NULL,
    "detail" TEXT,
    "patient_id" INTEGER,
    "ip" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_audit_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "support_sessions_license_id_started_at_idx" ON "support_sessions"("license_id", "started_at");
CREATE INDEX "platform_audit_logs_license_id_created_at_idx" ON "platform_audit_logs"("license_id", "created_at");
CREATE INDEX "platform_audit_logs_created_at_idx" ON "platform_audit_logs"("created_at");

COMMIT;
