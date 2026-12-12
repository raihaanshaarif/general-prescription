import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { rawPrisma } from "@/lib/db";
import { validateBody } from "@/lib/validations";
import { loginSchema, requireSuperAdmin } from "@/lib/superadmin";
import { PLATFORM_ROLES } from "@/lib/platform-roles";
import { platformAudit } from "@/lib/support";

const ROLE_KEYS = Object.keys(PLATFORM_ROLES) as [string, ...string[]];
const select = { id: true, username: true, firstName: true, lastName: true, email: true, phone: true, status: true, platformRole: true, totpEnabled: true, currentLogin: true, mustChangePassword: true } as const;

/** GET: every super admin login, with role. Owner only. */
export async function GET() {
  const caller = await requireSuperAdmin("staff");
  if (caller instanceof NextResponse) return caller;
  const staff = await rawPrisma.user.findMany({ where: { userType: "superadmin" }, select, orderBy: { id: "asc" } });
  return NextResponse.json(staff.map((s) => ({ ...s, platformRole: s.platformRole ?? "owner", you: s.id === caller.id })));
}

/** POST: a new super admin login with a role. Owner only; they may change the password from their menu. */
export async function POST(req: NextRequest) {
  const caller = await requireSuperAdmin("staff");
  if (caller instanceof NextResponse) return caller;
  const parsed = validateBody(loginSchema.and(z.object({ platformRole: z.enum(ROLE_KEYS) })), await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const d = parsed.data;
  if (await rawPrisma.user.findUnique({ where: { username: d.username } })) return NextResponse.json({ error: `The username ${d.username} is taken` }, { status: 409 });
  const created = await rawPrisma.user.create({
    data: {
      licenseId: null,
      username: d.username,
      password: await bcrypt.hash(d.password, 10),
      firstName: d.firstName,
      lastName: d.lastName,
      email: d.email || null,
      phone: d.phone || null,
      userType: "superadmin",
      platformRole: d.platformRole === "owner" ? null : d.platformRole,
      status: "active",
      mustChangePassword: false,
    },
    select,
  });
  await platformAudit({ superAdminId: caller.id, action: `staff added: ${created.username} (${d.platformRole})` });
  return NextResponse.json(created, { status: 201 });
}
