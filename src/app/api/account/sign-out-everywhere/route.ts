import { NextResponse } from "next/server";
// Your own login, whichever clinic it belongs to (the super admin has none)
import { rawPrisma as prisma } from "@/lib/db";
import { auth } from "@/lib/auth";

/** POST /api/account/sign-out-everywhere: ends every session of the signed-in user, on every device. */
export async function POST() {
  const session = await auth();
  const userId = Number((session?.user as { id?: unknown } | undefined)?.id);
  if (!session?.user || !Number.isInteger(userId)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await prisma.user.update({ where: { id: userId }, data: { sessionsValidAfter: new Date() } });
  return NextResponse.json({ success: true });
}
