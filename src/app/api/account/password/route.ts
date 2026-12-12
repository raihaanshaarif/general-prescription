import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
// Your own login, whichever clinic it belongs to (the super admin has none)
import { rawPrisma as prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { passwordProblem } from "@/lib/password-policy";

/**
 * POST /api/account/password  { currentPassword, newPassword }
 * Any signed-in user changes their own password. The current password is
 * required so an unattended, logged-in computer cannot be used to take over the account.
 */
export async function POST(req: NextRequest) {
  const session = await auth();
  const userId = Number((session?.user as { id?: unknown } | undefined)?.id);
  if (!session?.user || !Number.isInteger(userId)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Guessing the current password from a signed-in session is limited like login is
  const { allowed } = await rateLimit(`password-change:${userId}`, { windowMs: 15 * 60_000, maxRequests: 8 });
  if (!allowed) {
    return NextResponse.json({ error: "Too many attempts. Try again in a few minutes." }, { status: 429 });
  }

  const body = await req.json().catch(() => null);
  const currentPassword = typeof body?.currentPassword === "string" ? body.currentPassword : "";
  const newPassword = typeof body?.newPassword === "string" ? body.newPassword : "";

  if (newPassword === currentPassword) {
    return NextResponse.json({ error: "The new password must be different from the current one" }, { status: 400 });
  }

  const user = await prisma.user.findUnique({ where: { id: userId }, select: { password: true, username: true } });
  if (!user || !(await bcrypt.compare(currentPassword, user.password))) {
    return NextResponse.json({ error: "The current password is not correct" }, { status: 400 });
  }
  const problem = passwordProblem(newPassword, user.username);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  // Every session, this one included, ends: the user logs in again with the new password.
  await prisma.user.update({
    where: { id: userId },
    data: { password: await bcrypt.hash(newPassword, 10), mustChangePassword: false, sessionsValidAfter: new Date() },
  });
  return NextResponse.json({ success: true });
}
