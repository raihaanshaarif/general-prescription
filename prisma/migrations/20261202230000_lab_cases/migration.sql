-- CreateTable
CREATE TABLE "lab_cases" (
    "id" SERIAL NOT NULL,
    "patient_id" INTEGER NOT NULL,
    "doctor_id" INTEGER NOT NULL,
    "appointment_id" INTEGER,
    "chamber_id" INTEGER,
    "lab" TEXT NOT NULL,
    "work" TEXT NOT NULL,
    "teeth" TEXT NOT NULL DEFAULT '',
    "shade" TEXT,
    "instructions" TEXT,
    "cost" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'sent',
    "sent_date" TIMESTAMP(3) NOT NULL,
    "due_date" TIMESTAMP(3),
    "received_date" TIMESTAMP(3),
    "fitted_date" TIMESTAMP(3),
    "remake_count" INTEGER NOT NULL DEFAULT 0,
    "remake_reason" TEXT,
    "created_by" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lab_cases_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "lab_cases_status_due_date_idx" ON "lab_cases"("status", "due_date");

-- CreateIndex
CREATE INDEX "lab_cases_patient_id_idx" ON "lab_cases"("patient_id");

-- CreateIndex
CREATE INDEX "lab_cases_chamber_id_sent_date_idx" ON "lab_cases"("chamber_id", "sent_date");

-- AddForeignKey
ALTER TABLE "lab_cases" ADD CONSTRAINT "lab_cases_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_cases" ADD CONSTRAINT "lab_cases_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_cases" ADD CONSTRAINT "lab_cases_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_cases" ADD CONSTRAINT "lab_cases_chamber_id_fkey" FOREIGN KEY ("chamber_id") REFERENCES "chambers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

