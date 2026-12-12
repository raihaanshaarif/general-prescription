-- DropForeignKey
ALTER TABLE "prescriptions" DROP CONSTRAINT "prescriptions_appointment_id_fkey";

-- DropForeignKey
ALTER TABLE "treatment_plan_records" DROP CONSTRAINT "treatment_plan_records_appointment_id_fkey";

-- DropForeignKey
ALTER TABLE "prosthodontics" DROP CONSTRAINT "prosthodontics_appointment_id_fkey";

-- AddForeignKey
ALTER TABLE "prescriptions" ADD CONSTRAINT "prescriptions_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "treatment_plan_records" ADD CONSTRAINT "treatment_plan_records_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prosthodontics" ADD CONSTRAINT "prosthodontics_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

