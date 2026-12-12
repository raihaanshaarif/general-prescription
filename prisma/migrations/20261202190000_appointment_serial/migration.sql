-- Queue (serial) number per doctor, chamber and clinic day, in booking order
ALTER TABLE "appointments" ADD COLUMN "serial" INTEGER;

CREATE INDEX "appointments_doctor_id_datetime_idx" ON "appointments"("doctor_id", "datetime");

-- Number existing appointments the same way: by booking time within each doctor's chamber day (Dhaka time)
UPDATE "appointments" a
SET "serial" = n.rn
FROM (
  SELECT id,
         ROW_NUMBER() OVER (
           PARTITION BY doctor_id, chamber_id, (("datetime" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Dhaka')::date
           ORDER BY created_at, id
         ) AS rn
  FROM "appointments"
) n
WHERE a.id = n.id;
