import { NextRequest, NextResponse } from "next/server";
import { rawPrisma } from "@/lib/db";
import { validateBody } from "@/lib/validations";
import { requireSuperAdmin } from "@/lib/superadmin";
import { announcementSchema, toAnnouncementData } from "@/lib/announcements";

/** GET: every announcement, newest first. */
export async function GET() {
  const caller = await requireSuperAdmin("announcements");
  if (caller instanceof NextResponse) return caller;
  return NextResponse.json(await rawPrisma.announcement.findMany({ orderBy: { id: "desc" }, take: 200 }));
}

/** POST: a new announcement for every clinic or chosen ones. */
export async function POST(req: NextRequest) {
  const caller = await requireSuperAdmin("announcements");
  if (caller instanceof NextResponse) return caller;
  const parsed = validateBody(announcementSchema, await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const created = await rawPrisma.announcement.create({ data: { ...toAnnouncementData(parsed.data), createdBy: caller.id || null } });
  return NextResponse.json(created, { status: 201 });
}
