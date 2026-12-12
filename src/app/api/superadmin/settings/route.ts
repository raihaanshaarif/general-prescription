import { NextRequest, NextResponse } from "next/server";
import { rawPrisma } from "@/lib/db";
import { validateBody } from "@/lib/validations";
import { requireSuperAdmin } from "@/lib/superadmin";
import { platformSettingsSchema } from "@/lib/packages";
import { clearLicenseCache } from "@/lib/license-check";

export async function GET() {
  const caller = await requireSuperAdmin("dashboard");
  if (caller instanceof NextResponse) return caller;
  const s = await rawPrisma.platformSettings.findUnique({ where: { id: 1 } });
  return NextResponse.json(s ?? { graceDays: 7, invoiceDueDays: 7 });
}

/** PUT {graceDays}: days a clinic keeps working normally after its subscription ends. */
export async function PUT(req: NextRequest) {
  const caller = await requireSuperAdmin("settings");
  if (caller instanceof NextResponse) return caller;
  const parsed = validateBody(platformSettingsSchema, await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const saved = await rawPrisma.platformSettings.upsert({ where: { id: 1 }, create: { id: 1, ...parsed.data }, update: parsed.data });
  // Every clinic's stage may have changed
  clearLicenseCache();
  return NextResponse.json(saved);
}
