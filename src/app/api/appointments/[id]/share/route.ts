import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { canAccessPatient } from "@/lib/access";
import { createShare, isLocalHost } from "@/lib/rx-share";

async function guard(idParam: string) {
  const session = await auth();
  if (!session?.user) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  const user = session.user as any;
  const id = parseInt(idParam);
  const appt = Number.isInteger(id)
    ? await prisma.appointment.findUnique({ where: { id }, select: { id: true, patientId: true, prescription: { select: { id: true } } } })
    : null;
  if (!appt || !(await canAccessPatient(user, appt.patientId))) return { error: NextResponse.json({ error: "Not found" }, { status: 404 }) };
  return { user, appt };
}

/**
 * POST: make a private link to this visit's prescription for the patient to
 * open on their phone, good for 90 days (SHARE_DAYS). Says whether the address is one a
 * phone outside the clinic can reach.
 */
export async function POST(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const g = await guard((await props.params).id);
  if (g.error) return g.error;
  if (!g.appt.prescription) return NextResponse.json({ error: "Save the prescription first" }, { status: 409 });
  const { token, expiresAt } = await createShare(g.appt.id, Number(g.user.id) || null);
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || new URL(req.url).host;
  const proto = req.headers.get("x-forwarded-proto") || new URL(req.url).protocol.replace(":", "");
  return NextResponse.json({ url: `${proto}://${host}/rx/${token}`, expiresAt, reachable: !isLocalHost(host) }, { status: 201 });
}

/** DELETE: turn off every link made for this visit. */
export async function DELETE(_req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const g = await guard((await props.params).id);
  if (g.error) return g.error;
  const { count } = await prisma.prescriptionShare.updateMany({
    where: { appointmentId: g.appt.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return NextResponse.json({ revoked: count });
}
