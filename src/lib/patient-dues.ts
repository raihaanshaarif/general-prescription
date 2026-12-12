import { prisma } from "@/lib/db";

/** Bills that no longer count as money owed */
export const CLOSED_BILL_STATUSES = ["settled", "written-off", "abandoned"];

/** Outstanding due per patient, for the patients given. Patients who owe nothing are left out. */
export async function getPatientDues(patientIds: number[]): Promise<Record<number, number>> {
  const ids = Array.from(new Set(patientIds));
  if (ids.length === 0) return {};
  const rows = await prisma.bill.groupBy({
    by: ["patientId"],
    where: { patientId: { in: ids }, dueAmount: { gt: 0 }, billStatus: { notIn: CLOSED_BILL_STATUSES } },
    _sum: { dueAmount: true },
  });
  const dues: Record<number, number> = {};
  for (const row of rows) {
    const due = Number(row._sum.dueAmount ?? 0);
    if (due > 0) dues[row.patientId] = due;
  }
  return dues;
}
