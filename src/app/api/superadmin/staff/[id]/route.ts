import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { rawPrisma } from "@/lib/db";
import { validateBody } from "@/lib/validations";
import { idParam, requireSuperAdmin } from "@/lib/superadmin";
import { PLATFORM_ROLES } from "@/lib/platform-roles";
import { passwordProblem } from "@/lib/password-policy";
import { platformAudit } from "@/lib/support";

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("role"), platformRole: z.enum(Object.keys(PLATFORM_ROLES) as [string, ...string[]]) }),
  z.object({ action: z.literal("turn-off") }),
  z.object({ action: z.literal("turn-on") }),
  z.object({ action: z.literal("reset-password"), password: z.string() }),
  z.object({ action: z.literal("reset-two-factor") }),
]);

/**
 * PATCH: change a staff member's role, turn their login off or on, set a temporary password, or
 * turn off their two-factor sign-in (a lost phone). Owner only. There is always an owner left,
 * and nobody turns off or demotes themselves.
 */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const caller = await requireSuperAdmin("staff");
  if (caller instanceof NextResponse) return caller;
  const id = idParam((await params).id);
  const target = id ? await rawPrisma.user.findUnique({ where: { id } }) : null;
  if (!target || target.userType !== "superadmin") return NextResponse.json({ error: "Staff login not found" }, { status: 404 });
  const parsed = validateBody(actionSchema, await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const d = parsed.data;

  const self = target.id === caller.id;
  if (self && (d.action === "turn-off" || (d.action === "role" && d.platformRole !== "owner"))) {
    return NextResponse.json({ error: "You can't turn off or change your own role. Ask another owner." }, { status: 409 });
  }
  const wasOwner = !target.platformRole;
  if (wasOwner && (d.action === "turn-off" || (d.action === "role" && d.platformRole !== "owner"))) {
    const owners = await rawPrisma.user.count({ where: { userType: "superadmin", status: "active", platformRole: null } });
    if (owners <= 1) return NextResponse.json({ error: "There must always be an owner" }, { status: 409 });
  }
  if (d.action === "reset-password") {
    const problem = passwordProblem(d.password, target.username);
    if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  }
  const data =
    d.action === "role"
      ? { platformRole: d.platformRole === "owner" ? null : d.platformRole }
      : d.action === "turn-off"
      ? { status: "inactive" as const, sessionsValidAfter: new Date() }
      : d.action === "turn-on"
      ? { status: "active" as const }
      : d.action === "reset-password"
      ? { password: await bcrypt.hash(d.password, 10), mustChangePassword: false, sessionsValidAfter: new Date() }
      : { totpEnabled: false, totpSecret: null };
  await rawPrisma.user.update({ where: { id: target.id }, data });
  await platformAudit({ superAdminId: caller.id, action: `staff ${d.action}: ${target.username}${d.action === "role" ? ` → ${d.platformRole}` : ""}` });
  return NextResponse.json({ success: true });
}
