-- On-examination findings, vitals, referral and a special note on prescriptions.
ALTER TABLE "prescriptions" ADD COLUMN "on_examination" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "prescriptions" ADD COLUMN "vitals" JSONB;
ALTER TABLE "prescriptions" ADD COLUMN "referral" JSONB;
ALTER TABLE "prescriptions" ADD COLUMN "special_note" TEXT;
