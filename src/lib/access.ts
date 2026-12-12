import { NextResponse } from "next/server";
import { platformAudit, sessionSupport } from "./support";
import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { headers } from "next/headers";
import { getClientIP } from "./rate-limit";

export type SessionUser = { id?: unknown; doctorId?: unknown; userType?: string };

export const isAdmin = (user: SessionUser) =>
  user.userType === "admin" || user.userType === "superadmin";

/**
 * The patients a user may see. Admins see every patient. Everyone else sees the
 * patients of the chambers they work at, whichever doctor treated them there:
 * a patient belongs to a chamber once they have an appointment there, or were
 * registered by someone who works there. A doctor also keeps every patient they
 * have treated themselves, in any chamber. Soft-deleted patients are hidden from everyone.
 */
export function patientScope(user: SessionUser): Prisma.PatientWhereInput {
  if (isAdmin(user)) return { deletedAt: null };
  const me = Number(user.id);
  const ids = [user.id, user.doctorId].map(Number).filter(Number.isInteger);
  if (!Number.isInteger(me)) return { deletedAt: null, id: -1 };
  // Chambers this user works at, as a doctor or as staff
  const myChamber: Prisma.ChamberWhereInput = {
    OR: [{ doctorChambers: { some: { doctorId: me } } }, { staffChambers: { some: { staffId: me } } }],
  };
  return {
    deletedAt: null,
    OR: [
      { createdBy: { in: ids } },
      { appointments: { some: { doctorId: { in: ids } } } },
      { appointments: { some: { chamber: myChamber } } },
      {
        creator: {
          OR: [{ doctorChambers: { some: { chamber: myChamber } } }, { staffChambers: { some: { chamber: myChamber } } }],
        },
      },
    ],
  };
}

export async function canAccessPatient(user: SessionUser, patientId: number): Promise<boolean> {
  if (!Number.isInteger(patientId)) return false;
  const hit = await prisma.patient.findFirst({
    where: { AND: [{ id: patientId }, patientScope(user)] },
    select: { id: true },
  });
  return !!hit;
}

// HIPAA asks for audit records to be kept 6 years; override with AUDIT_RETENTION_DAYS.
const AUDIT_RETENTION_DAYS = Number(process.env.AUDIT_RETENTION_DAYS) || 6 * 365;

/** Append one row to the patient access audit trail. */
export async function audit(entry: { user: SessionUser; patientId?: number | null; action: string; allowed?: boolean; ip?: string | null }) {
  // A super admin inside the clinic for support: recorded for the platform, never in the clinic's log
  const support = sessionSupport(entry.user);
  if (support) {
    return platformAudit({
      superAdminId: support.realUserId,
      licenseId: support.licenseId,
      sessionId: support.sessionId,
      action: entry.allowed === false ? `${entry.action} (refused)` : entry.action,
      patientId: entry.patientId ?? null,
      ip: entry.ip ?? null,
    });
  }
  const userId = Number(entry.user.id);
  // Roughly 1 call in 1000 prunes rows past the retention window, so the table can't grow forever.
  if (Math.random() < 0.001) {
    await prisma.auditLog.deleteMany({
      where: { createdAt: { lt: new Date(Date.now() - AUDIT_RETENTION_DAYS * 86_400_000) } },
    });
  }
  return prisma.auditLog.create({
    data: {
      userId: Number.isInteger(userId) ? userId : null,
      patientId: entry.patientId ?? null,
      action: entry.action,
      allowed: entry.allowed ?? true,
      ip: entry.ip ?? null,
    },
  });
}

/**
 * Resolves the patient behind an appointment or bill, records the access in the audit log,
 * and returns a 404 response when the user may not see it.
 */
export async function denyPatientAccess(
  req: Request,
  user: SessionUser,
  ref: { patientId?: number; appointmentId?: number; billId?: number }
): Promise<NextResponse | null> {
  let patientId = ref.patientId;
  if (ref.appointmentId !== undefined && Number.isInteger(ref.appointmentId)) {
    patientId = (await prisma.appointment.findUnique({ where: { id: ref.appointmentId }, select: { patientId: true } }))?.patientId;
  } else if (ref.billId !== undefined && Number.isInteger(ref.billId)) {
    patientId = (await prisma.bill.findUnique({ where: { id: ref.billId }, select: { patientId: true } }))?.patientId;
  }
  const allowed = patientId !== undefined && (await canAccessPatient(user, patientId));
  await audit({
    user,
    patientId: patientId !== undefined && Number.isInteger(patientId) ? patientId : null,
    action: `${req.method} ${new URL(req.url).pathname}`,
    allowed,
    ip: getClientIP(req.headers),
  });
  // 404, not 403, so IDs of other clinics' patients can't be probed.
  return allowed ? null : NextResponse.json({ error: "Not found" }, { status: 404 });
}

/** For server-rendered pages: check access to a patient and record the view in the audit log. */
export async function canViewPatientPage(user: SessionUser, patientId: number, action: string) {
  const allowed = await canAccessPatient(user, patientId);
  await audit({
    user,
    patientId: Number.isInteger(patientId) ? patientId : null,
    action,
    allowed,
    ip: getClientIP(await headers()),
  });
  return allowed;
}

/** Record a list/report view (no single patient) from a server-rendered page. */
export async function auditView(user: SessionUser, action: string) {
  return audit({ user, action, ip: getClientIP(await headers()) });
}

/** Record a list/search API request (no single patient). The query string is left out on purpose: it can hold patient names. */
export function auditRequest(req: Request, user: SessionUser) {
  return audit({ user, action: `${req.method} ${new URL(req.url).pathname}`, ip: getClientIP(req.headers) });
}

/** Roles that see the clinic's billing, inventory, finance, reports and settings (matches the sidebar). */
export const CLINIC_MANAGER_ROLES = ["admin", "superadmin", "doctor"];

/** Prisma filter for everyone who sees patients: doctors, and admins who also practise. */
export const DOCTOR_WHERE = { OR: [{ userType: "doctor" as const }, { practicesAsDoctor: true }] };

/** Whether this login sees patients as a doctor (a doctor, or an admin who also practises). */
export const actsAsDoctor = (user: SessionUser & { practicesAsDoctor?: boolean }) =>
  String(user.userType) === "doctor" || user.practicesAsDoctor === true;

export const isClinicManager = (user: SessionUser) => CLINIC_MANAGER_ROLES.includes(String(user.userType));

/** Roles that may write clinical records: prescriptions, treatment status, discounts and templates. Staff and supervisors may not. */
export const canWriteClinical = isClinicManager;

/** 403 response for a staff or supervisor login trying a doctor-only change, or null when allowed. */
export function denyUnlessClinical(user: SessionUser, what = "make this change"): NextResponse | null {
  return canWriteClinical(user)
    ? null
    : NextResponse.json({ error: `Only a doctor or admin can ${what}` }, { status: 403 });
}
