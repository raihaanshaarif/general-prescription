import { prisma } from "./db";
import { billTreatmentStatus } from "./tooth-history";
import type { DiagnosisRecord } from "./types";

/** Keep the visit's treatment-plan bill status in step with the statuses on the chart. */
export async function syncBillTreatmentStatus(appointmentId: number, records: DiagnosisRecord[]) {
  const status = billTreatmentStatus(Array.isArray(records) ? records : []);
  const closed = status === "completed" || status === "abandoned";
  await prisma.bill.updateMany({
    where: { appointmentId, treatmentType: "treatment_plan", treatmentStatus: { not: status } },
    data: { treatmentStatus: status, treatmentEndDate: closed ? new Date() : null },
  });
}
