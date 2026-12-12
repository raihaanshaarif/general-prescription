import { createHash, randomBytes } from "crypto";
import { prisma, rawPrisma } from "@/lib/db";
import { resolvePrintLayout } from "@/lib/print-layout";
import { normalizeInvestigations } from "@/lib/investigations";
import { normalizeReferral, normalizeVitals } from "@/lib/prescription-extras";
import type { PrescriptionData } from "@/lib/types";

/** How long a shared prescription link keeps working. */
export const SHARE_DAYS = 30;

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

/** A new private link for one visit's prescription. Only the hash is stored, so a database copy cannot open it. */
export async function createShare(appointmentId: number, userId: number | null) {
  const token = randomBytes(24).toString("base64url");
  const expiresAt = new Date(Date.now() + SHARE_DAYS * 86400_000);
  await prisma.prescriptionShare.create({ data: { token: hash(token), appointmentId, createdBy: userId, expiresAt } });
  return { token, expiresAt };
}

/**
 * The visit a link opens, or null when it is unknown, expired or turned off. Counts the view.
 * The person opening it is not signed in, so the link is looked up across all clinics; the
 * prescription itself is then read as the link's own clinic (withLicense).
 */
export async function openShare(token: string) {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  const share = await rawPrisma.prescriptionShare.findUnique({ where: { token: hash(token) } });
  if (!share || share.revokedAt || share.expiresAt < new Date()) return null;
  await rawPrisma.prescriptionShare.update({ where: { id: share.id }, data: { views: { increment: 1 }, lastViewedAt: new Date() } });
  return share;
}

/** Hosts a patient's phone cannot reach, so a link to them is no use in WhatsApp. */
export const isLocalHost = (host: string) =>
  /^(localhost|127\.|0\.0\.0\.0|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?)/i.test(host) || /\.local(:\d+)?$/i.test(host);

/** Everything the printed prescription needs for one visit, the same as the appointment screen shows. */
export async function loadPaper(appointmentId: number) {
  const a = await prisma.appointment.findUnique({
    where: { id: appointmentId },
    include: { patient: true, doctor: true, prescription: true, chamber: true },
  });
  if (!a || !a.prescription || a.patient.deletedAt) return null;
  const [settings, defaultChamber] = await Promise.all([
    prisma.settings.findFirst(),
    prisma.chamber.findFirst({ where: { isDefault: true } }),
  ]);
  const layout = await resolvePrintLayout(a.doctorId, (a.chamber ?? defaultChamber) as any, settings);
  const p = a.prescription;
  const age = a.patient.dob
    ? Math.floor((Date.now() - a.patient.dob.getTime()) / (365.25 * 86400_000))
    : ((a.patient as any).age ?? null);
  const data: PrescriptionData = {
    chiefComplaints: p.chiefComplaints,
    medicalHistory: p.systemicAlerts,
    dentalHistory: (p as any).dentalHistory || [],
    investigations: normalizeInvestigations(p.investigations),
    onExamination: p.onExamination ?? [],
    vitals: normalizeVitals(p.vitals),
    referral: normalizeReferral(p.referral),
    specialNote: p.specialNote ?? "",
    treatmentPlans: (p.treatmentPlans as any) || [],
    medicines: (p.medicines as any) || [],
    medicineHistory: (p.medicineHistory as any) || [],
    suggestions: (p.suggestions as any) || [],
    teethDrawing: p.teethDrawing || "",
    teethType: (p.teethType as any) || "Permanent",
    department: (p.department as any) || {},
    planRecords: (p.planRecords as any) || {},
    nextVisitDate: p.nextVisitDate?.toISOString().split("T")[0] || "",
  };
  return {
    clinic: settings?.companyName || "Dental Clinic",
    patient: {
      id: a.patient.id,
      patientNo: a.patient.patientNo,
      name: a.patient.name,
      gender: a.patient.gender || "",
      phone: a.patient.phone || "",
      bloodGroup: a.patient.bloodGroup || "",
      age,
    },
    doctor: { name: `${a.doctor.firstName} ${a.doctor.lastName}`.trim(), designation: a.doctor.designation || "" },
    appointment: { id: a.id, datetime: a.datetime.toISOString() },
    data,
    settings: { printHeader: settings?.printHeader || "", ...layout },
  };
}
