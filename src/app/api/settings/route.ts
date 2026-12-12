import { NextRequest, NextResponse } from "next/server";
import { prisma, currentLicenseId } from "@/lib/db";
import { auth } from "@/lib/auth";
import { sanitizeHtml } from "@/lib/sanitize-html";
import { isAdmin } from "@/lib/access";
import { z } from "zod";

const html = z.string().max(20_000);
const settingsSchema = z.object({
  companyName: z.string().trim().max(200).optional(),
  companyTagline: z.string().max(300).nullable().optional(),
  printHeader: html.nullable().optional(),
  printHeaderLeft: html.nullable().optional(),
  printHeaderRight: html.nullable().optional(),
  printFooter: html.nullable().optional(),
});

export async function GET() {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // The super admin has no clinic, so no clinic settings
  if ((session.user as { userType?: string }).userType === "superadmin") {
    return NextResponse.json({ companyName: "Medical Clinic" });
  }

  // The signed-in user's own clinic's settings (the database client adds the clinic)
  const settings = await prisma.settings.findFirst();

  return NextResponse.json(settings || { companyName: "Medical Clinic" });
}

export async function PUT(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isAdmin(session.user as any)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const parsed = settingsSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid settings" }, { status: 400 });
  }
  const body = parsed.data;

  const settings = await prisma.settings.upsert({
    where: { licenseId: await currentLicenseId() },
    update: {
      ...(body.companyName && { companyName: body.companyName }),
      ...(body.companyTagline !== undefined && { companyTagline: body.companyTagline }),
      ...(body.printHeader !== undefined && { printHeader: sanitizeHtml(body.printHeader) }),
      ...(body.printHeaderLeft !== undefined && { printHeaderLeft: sanitizeHtml(body.printHeaderLeft) }),
      ...(body.printHeaderRight !== undefined && { printHeaderRight: sanitizeHtml(body.printHeaderRight) }),
      ...(body.printFooter !== undefined && { printFooter: sanitizeHtml(body.printFooter) }),
    },
    create: {
      companyName: body.companyName || "Medical Clinic",
      companyTagline: body.companyTagline || null,
    },
  });

  return NextResponse.json(settings);
}
