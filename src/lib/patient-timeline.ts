import { prisma } from "./db";
import { visitTypeLabel } from "./visit-type";

/** One thing that happened to a patient, for the profile's timeline. */
export type TimelineEvent =
  | {
      kind: "visit";
      at: string;
      id: number;
      doctorName: string;
      chamberName: string;
      status: string;
      serial: number | null;
      visitType: string;
      complaints: string[];
      diagnosis: string[];
      nextVisit: string | null;
    }
  | { kind: "bill"; at: string; id: number; billNumber: string; title: string; amount: number; due: number; status: string; appointmentId: number | null }
  | { kind: "payment"; at: string; id: number; receiptNumber: string; amount: number; method: string; billNumber: string; reversed: boolean; reason: string | null }
  | { kind: "adjustment"; at: string; id: number; number: string; type: string; amount: number; reason: string; billNumber: string }
  | { kind: "lab"; at: string; id: number; caseNo: number; lab: string; work: string; teeth: string; status: string; dueDate: string | null; receivedDate: string | null; fittedDate: string | null; remakeCount: number };

/** Visits, bills, payments, adjustments and lab work of a patient, newest first. */
export async function getPatientTimeline(patientId: number): Promise<TimelineEvent[]> {
  const [appointments, bills, payments, adjustments, labCases] = await Promise.all([
    prisma.appointment.findMany({
      where: { patientId },
      select: {
        id: true,
        datetime: true,
        status: true,
        serial: true,
        visitType: true,
        doctor: { select: { firstName: true, lastName: true } },
        chamber: { select: { name: true } },
        prescription: { select: { chiefComplaints: true, diagnosis: true, nextVisitDate: true } },
      },
    }),
    prisma.bill.findMany({
      where: { patientId },
      select: { id: true, billNumber: true, treatmentType: true, treatmentDescription: true, netAmount: true, dueAmount: true, billStatus: true, createdAt: true, appointmentId: true },
    }),
    prisma.paymentTransaction.findMany({
      where: { patientId },
      select: { id: true, receiptNumber: true, amount: true, paymentMethod: true, paymentDate: true, reversedAt: true, reversalReason: true, bill: { select: { billNumber: true } } },
    }),
    prisma.billAdjustment.findMany({
      where: { patientId, status: "approved" },
      select: { id: true, adjustmentNumber: true, adjustmentType: true, adjustmentAmount: true, adjustmentReason: true, createdAt: true, bill: { select: { billNumber: true } } },
    }),
    prisma.labCase.findMany({
      where: { patientId },
      select: { id: true, caseNo: true, vendor: { select: { name: true } }, work: true, teeth: true, status: true, sentDate: true, dueDate: true, receivedDate: true, fittedDate: true, remakeCount: true },
    }),
  ]);

  const events: TimelineEvent[] = [
    ...appointments.map((a): TimelineEvent => ({
      kind: "visit",
      at: a.datetime.toISOString(),
      id: a.id,
      doctorName: `${a.doctor.firstName} ${a.doctor.lastName}`.trim(),
      chamberName: a.chamber?.name ?? "",
      status: a.status,
      serial: a.serial,
      visitType: visitTypeLabel(a.visitType),
      complaints: a.prescription?.chiefComplaints ?? [],
      diagnosis: a.prescription?.diagnosis ?? [],
      nextVisit: a.prescription?.nextVisitDate?.toISOString() ?? null,
    })),
    ...bills.map((b): TimelineEvent => ({
      kind: "bill",
      at: b.createdAt.toISOString(),
      id: b.id,
      billNumber: b.billNumber,
      title: b.treatmentType === "investigation" ? "Investigations" : b.treatmentDescription || b.treatmentType,
      amount: Number(b.netAmount),
      due: Number(b.dueAmount),
      status: b.billStatus,
      appointmentId: b.appointmentId,
    })),
    ...payments.map((p): TimelineEvent => ({
      kind: "payment",
      at: p.paymentDate.toISOString(),
      id: p.id,
      receiptNumber: p.receiptNumber,
      amount: Number(p.amount),
      method: p.paymentMethod,
      billNumber: p.bill.billNumber,
      reversed: !!p.reversedAt,
      reason: p.reversalReason,
    })),
    ...adjustments.map((x): TimelineEvent => ({
      kind: "adjustment",
      at: x.createdAt.toISOString(),
      id: x.id,
      number: x.adjustmentNumber,
      type: x.adjustmentType,
      amount: Number(x.adjustmentAmount),
      reason: x.adjustmentReason,
      billNumber: x.bill.billNumber,
    })),
    ...labCases.map((c): TimelineEvent => ({
      kind: "lab",
      at: c.sentDate.toISOString(),
      id: c.id,
      caseNo: c.caseNo,
      lab: c.vendor.name,
      work: c.work,
      teeth: c.teeth,
      status: c.status,
      dueDate: c.dueDate?.toISOString() ?? null,
      receivedDate: c.receivedDate?.toISOString() ?? null,
      fittedDate: c.fittedDate?.toISOString() ?? null,
      remakeCount: c.remakeCount,
    })),
  ];
  return events.sort((a, b) => b.at.localeCompare(a.at));
}
