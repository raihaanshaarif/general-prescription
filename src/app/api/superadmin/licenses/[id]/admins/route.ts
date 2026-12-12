import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { rawPrisma } from "@/lib/db";
import { validateBody } from "@/lib/validations";
import { idParam, loginSchema, requireSuperAdmin } from "@/lib/superadmin";

/**
 * Another admin login for a clinic, e.g. when its only admin has left or is locked out.
 * The new admin must replace the temporary password at first sign-in. Counts against the plan's
 * user limit like any other login, but the super admin may go over it.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const caller = await requireSuperAdmin("clinicUsers");
  if (caller instanceof NextResponse) return caller;
  const licenseId = idParam((await params).id);
  if (!licenseId) return NextResponse.json({ error: "Invalid clinic" }, { status: 400 });

  const parsed = validateBody(loginSchema, await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const d = parsed.data;

  if (!(await rawPrisma.license.findUnique({ where: { id: licenseId }, select: { id: true } }))) {
    return NextResponse.json({ error: "Clinic not found" }, { status: 404 });
  }
  if (await rawPrisma.user.findUnique({ where: { username: d.username } })) {
    return NextResponse.json({ error: `The username ${d.username} is taken` }, { status: 409 });
  }

  const admin = await rawPrisma.user.create({
    data: {
      licenseId,
      username: d.username,
      password: await bcrypt.hash(d.password, 10),
      firstName: d.firstName,
      lastName: d.lastName,
      email: d.email || null,
      phone: d.phone || null,
      userType: "admin",
      practicesAsDoctor: d.practicesAsDoctor,
      status: "active",
      mustChangePassword: false,
    },
    select: { id: true, username: true, firstName: true, lastName: true, status: true, mustChangePassword: true, practicesAsDoctor: true },
  });
  return NextResponse.json(admin, { status: 201 });
}
