import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import { z } from "zod";
import { rawPrisma } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/superadmin";
import { newSecret, otpauthUri, verifyTotp } from "@/lib/totp";
import { platformAudit } from "@/lib/support";

/**
 * Two-factor sign-in for the signed-in super admin.
 * GET: whether it is on; when off, a new secret and QR code to scan (kept until turned on).
 * POST {code}: turn it on with a code from the app. DELETE {code}: turn it off.
 */
export async function GET() {
  const caller = await requireSuperAdmin("dashboard");
  if (caller instanceof NextResponse) return caller;
  const me = await rawPrisma.user.findUniqueOrThrow({ where: { id: caller.id }, select: { username: true, totpEnabled: true, totpSecret: true } });
  if (me.totpEnabled) return NextResponse.json({ enabled: true });
  const secret = me.totpSecret ?? newSecret();
  if (!me.totpSecret) await rawPrisma.user.update({ where: { id: caller.id }, data: { totpSecret: secret } });
  const settings = await rawPrisma.platformSettings.findUnique({ where: { id: 1 }, select: { companyName: true } });
  const uri = otpauthUri(secret, me.username, settings?.companyName || "Prescription Super Admin");
  return NextResponse.json({ enabled: false, secret, qr: await QRCode.toDataURL(uri, { margin: 1, width: 220 }) });
}

const codeSchema = z.object({ code: z.string().trim().min(6).max(7) });

export async function POST(req: NextRequest) {
  const caller = await requireSuperAdmin("dashboard");
  if (caller instanceof NextResponse) return caller;
  const parsed = codeSchema.safeParse(await req.json().catch(() => null));
  const me = await rawPrisma.user.findUniqueOrThrow({ where: { id: caller.id }, select: { totpSecret: true, totpEnabled: true } });
  if (me.totpEnabled) return NextResponse.json({ error: "Two-factor sign-in is already on" }, { status: 409 });
  if (!parsed.success || !me.totpSecret || !(await verifyTotp(me.totpSecret, parsed.data.code))) {
    return NextResponse.json({ error: "That code is not right. Type the newest code from the app." }, { status: 400 });
  }
  await rawPrisma.user.update({ where: { id: caller.id }, data: { totpEnabled: true } });
  await platformAudit({ superAdminId: caller.id, action: "two-factor sign-in turned on" });
  return NextResponse.json({ enabled: true });
}

export async function DELETE(req: NextRequest) {
  const caller = await requireSuperAdmin("dashboard");
  if (caller instanceof NextResponse) return caller;
  const parsed = codeSchema.safeParse(await req.json().catch(() => null));
  const me = await rawPrisma.user.findUniqueOrThrow({ where: { id: caller.id }, select: { totpSecret: true, totpEnabled: true } });
  if (!me.totpEnabled || !me.totpSecret) return NextResponse.json({ enabled: false });
  if (!parsed.success || !(await verifyTotp(me.totpSecret, parsed.data.code))) {
    return NextResponse.json({ error: "That code is not right" }, { status: 400 });
  }
  await rawPrisma.user.update({ where: { id: caller.id }, data: { totpEnabled: false, totpSecret: null } });
  await platformAudit({ superAdminId: caller.id, action: "two-factor sign-in turned off" });
  return NextResponse.json({ enabled: false });
}
