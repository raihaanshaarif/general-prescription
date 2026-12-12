import { NextResponse } from "next/server";
// Your own login, whichever clinic it belongs to (the super admin has none)
import { rawPrisma as prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isRxLanguage, DEFAULT_RX_LANGUAGE } from "@/lib/rx-language";

/**
 * GET /api/account/rx-language: the prescription language the signed-in user works in: a
 * doctor's own, a staff member's doctor's. Settings opens the dose, meal, duration and advice
 * lists on this language. (Doctors change it on the Print Layout page.)
 */
export async function GET() {
  const session = await auth();
  const user = session?.user as { id?: unknown; doctorId?: unknown } | undefined;
  const userId = Number(user?.id);
  if (!session?.user || !Number.isInteger(userId)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const whose = user?.doctorId ? Number(user.doctorId) : userId;
  const row = await prisma.user.findUnique({ where: { id: whose }, select: { rxLanguage: true } });
  return NextResponse.json({ rxLanguage: isRxLanguage(row?.rxLanguage) ? row.rxLanguage : DEFAULT_RX_LANGUAGE });
}
