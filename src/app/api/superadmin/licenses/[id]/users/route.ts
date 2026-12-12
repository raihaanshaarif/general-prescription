import { NextRequest, NextResponse } from "next/server";
import { rawPrisma } from "@/lib/db";
import { idParam, requireSuperAdmin } from "@/lib/superadmin";

/** GET: a clinic's logins (never its hidden Support login), with when each last signed in. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const caller = await requireSuperAdmin("clinics");
  if (caller instanceof NextResponse) return caller;
  const id = idParam((await params).id);
  if (!id) return NextResponse.json({ error: "Invalid clinic" }, { status: 400 });
  const users = await rawPrisma.user.findMany({
    where: { licenseId: id, isSupport: false },
    select: { id: true, username: true, firstName: true, lastName: true, userType: true, practicesAsDoctor: true, status: true, phone: true, currentLogin: true, mustChangePassword: true },
    orderBy: [{ userType: "asc" }, { id: "asc" }],
  });
  return NextResponse.json(users);
}
