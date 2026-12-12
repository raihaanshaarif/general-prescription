import { prisma } from "./db";

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

// Numbers each clinic counts on its own, never reused (soft-deleted records keep theirs).
// Call inside a transaction; the lock makes two at the same moment queue up instead of
// getting the same number.

/** The clinic's next patient number (PIDN-1, PIDN-2 ...). */
export async function nextPatientNo(tx: Tx, licenseId: number): Promise<number> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('patient-no', ${licenseId}::bigint))`;
  const last = await tx.patient.aggregate({ where: { licenseId }, _max: { patientNo: true } });
  return (last._max.patientNo ?? 0) + 1;
}

/** The clinic's next appointment number (APPN-1, APPN-2 ...). */
export async function nextAppointmentNo(tx: Tx, licenseId: number): Promise<number> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('appointment-no', ${licenseId}::bigint))`;
  const last = await tx.appointment.aggregate({ where: { licenseId }, _max: { appointmentNo: true } });
  return (last._max.appointmentNo ?? 0) + 1;
}

/** The clinic's next lab case number (LAB-1, LAB-2 ...). */
export async function nextLabCaseNo(tx: Tx, licenseId: number): Promise<number> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('lab-case-no', ${licenseId}::bigint))`;
  const last = await tx.labCase.aggregate({ where: { licenseId }, _max: { caseNo: true } });
  return (last._max.caseNo ?? 0) + 1;
}
