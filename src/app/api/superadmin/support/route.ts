import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { rawPrisma } from "@/lib/db";
import { validateBody } from "@/lib/validations";
import { requireRealSuperAdmin } from "@/lib/superadmin";
import { platformAudit, supportUser, SUPPORT_MINUTES } from "@/lib/support";
import { getClientIP } from "@/lib/rate-limit";

const startSchema = z
  .object({
    licenseId: z.number().int().positive(),
    canWrite: z.boolean().default(false),
    reason: z.string().trim().max(300).optional().nullable(),
  })
  .refine((v) => !v.canWrite || (v.reason ?? "").length >= 3, { message: "Say why changes are needed", path: ["reason"] });

/**
 * POST: open a clinic for support. Returns the session to hand to the sign-in session (update).
 * The clinic is not told; the platform audit log records it. Any earlier open session of this
 * super admin is closed first.
 */
export async function POST(req: NextRequest) {
  const caller = await requireRealSuperAdmin();
  if (caller instanceof NextResponse) return caller;
  const parsed = validateBody(startSchema, await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const d = parsed.data;
  const license = await rawPrisma.license.findUnique({ where: { id: d.licenseId }, select: { id: true, clinicName: true } });
  if (!license) return NextResponse.json({ error: "Clinic not found" }, { status: 404 });

  await rawPrisma.supportSession.updateMany({ where: { superAdminId: caller.id, endedAt: null }, data: { endedAt: new Date() } });
  await supportUser(license.id);
  const session = await rawPrisma.supportSession.create({
    data: {
      superAdminId: caller.id,
      licenseId: license.id,
      canWrite: d.canWrite,
      reason: d.reason || null,
      endsAt: new Date(Date.now() + SUPPORT_MINUTES * 60_000),
    },
  });
  await platformAudit({
    superAdminId: caller.id,
    licenseId: license.id,
    sessionId: session.id,
    action: d.canWrite ? "support opened, changes allowed" : "support opened, view only",
    detail: d.reason || null,
    ip: getClientIP(req.headers),
  });
  return NextResponse.json({ id: session.id, clinicName: license.clinicName }, { status: 201 });
}

/** GET: support sessions and platform audit lines, newest first (optionally for one clinic). */
export async function GET(req: NextRequest) {
  const caller = await requireRealSuperAdmin();
  if (caller instanceof NextResponse) return caller;
  const licenseId = Number(req.nextUrl.searchParams.get("licenseId")) || undefined;
  const [sessions, lines, admins, clinics] = await Promise.all([
    rawPrisma.supportSession.findMany({ where: { licenseId }, orderBy: { id: "desc" }, take: 100 }),
    rawPrisma.platformAuditLog.findMany({ where: { licenseId }, orderBy: { id: "desc" }, take: 500 }),
    rawPrisma.user.findMany({ where: { userType: "superadmin" }, select: { id: true, firstName: true, lastName: true } }),
    rawPrisma.license.findMany({ select: { id: true, clinicName: true } }),
  ]);
  const who = Object.fromEntries(admins.map((a) => [a.id, `${a.firstName} ${a.lastName}`.trim()]));
  const clinic = Object.fromEntries(clinics.map((c) => [c.id, c.clinicName]));
  return NextResponse.json({
    sessions: sessions.map((s) => ({ ...s, superAdmin: who[s.superAdminId] ?? `#${s.superAdminId}`, clinicName: clinic[s.licenseId] ?? `#${s.licenseId}` })),
    lines: lines.map((l) => ({ ...l, superAdmin: l.superAdminId ? who[l.superAdminId] ?? `#${l.superAdminId}` : "", clinicName: l.licenseId ? clinic[l.licenseId] ?? "" : "" })),
  });
}
