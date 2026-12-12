-- Each doctor can have their own prescription print layout in each chamber
ALTER TABLE "doctor_chambers" ADD COLUMN "print_layout_set" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "doctor_chambers" ADD COLUMN "print_header_left" TEXT;
ALTER TABLE "doctor_chambers" ADD COLUMN "print_header_right" TEXT;
ALTER TABLE "doctor_chambers" ADD COLUMN "print_footer" TEXT;
ALTER TABLE "doctor_chambers" ADD COLUMN "print_header_disabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "doctor_chambers" ADD COLUMN "print_header_height" INTEGER;

-- Staff are assigned to chambers instead of to one doctor
CREATE TABLE "staff_chambers" (
    "id" SERIAL NOT NULL,
    "staff_id" INTEGER NOT NULL,
    "chamber_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "staff_chambers_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "staff_chambers_staff_id_chamber_id_key" ON "staff_chambers"("staff_id", "chamber_id");
CREATE INDEX "staff_chambers_chamber_id_idx" ON "staff_chambers"("chamber_id");

ALTER TABLE "staff_chambers" ADD CONSTRAINT "staff_chambers_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "staff_chambers" ADD CONSTRAINT "staff_chambers_chamber_id_fkey" FOREIGN KEY ("chamber_id") REFERENCES "chambers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Existing staff keep working where they work today: the chambers of their assigned doctor
INSERT INTO "staff_chambers" ("staff_id", "chamber_id")
SELECT u."id", dc."chamber_id"
FROM "users" u
JOIN "doctor_chambers" dc ON dc."doctor_id" = u."doctor_id"
WHERE u."user_type" NOT IN ('admin', 'doctor') AND u."doctor_id" IS NOT NULL
ON CONFLICT DO NOTHING;
