import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { rawPrisma } from "@/lib/db";
import { validateBody } from "@/lib/validations";
import { idParam, requireSuperAdmin } from "@/lib/superadmin";
import { passwordProblem } from "@/lib/password-policy";
import { platformAudit } from "@/lib/support";

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("reset-password"), password: z.string(), signOut: z.boolean().default(true) }),
  z.object({ action: z.literal("turn-off") }),
  z.object({ action: z.literal("turn-on") }),
  z.object({ action: z.literal("sign-out") }),
]);

/**
 * PATCH: help a clinic with one of its logins: set a new password (it works as given; they may
 * change it later from their menu), turn the login off or on, or sign it out everywhere. Recorded in the platform
 * audit log only.
 */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string; userId: string }> }) {
  const caller = await requireSuperAdmin("clinicUsers");
  if (caller instanceof NextResponse) return caller;
  const p = await params;
  const licenseId = idParam(p.id);
  const userId = idParam(p.userId);
  const user = licenseId && userId ? await rawPrisma.user.findUnique({ where: { id: userId } }) : null;
  if (!user || user.licenseId !== licenseId || user.isSupport) return NextResponse.json({ error: "Login not found" }, { status: 404 });
  const parsed = validateBody(actionSchema, await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const d = parsed.data;

  if (d.action === "reset-password") {
    const problem = passwordProblem(d.password, user.username);
    if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  }
  const data =
    d.action === "reset-password"
      ? { password: await bcrypt.hash(d.password, 10), mustChangePassword: false, ...(d.signOut && { sessionsValidAfter: new Date() }) }
      : d.action === "turn-off"
      ? { status: "inactive" as const, sessionsValidAfter: new Date() }
      : d.action === "turn-on"
      ? { status: "active" as const }
      : { sessionsValidAfter: new Date() };
  await rawPrisma.user.update({ where: { id: user.id }, data });
  await platformAudit({ superAdminId: caller.id || null, licenseId, action: `${d.action} ${user.username}` });
  return NextResponse.json({ success: true });
}
