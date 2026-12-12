import { NextRequest, NextResponse } from "next/server";
import { rawPrisma } from "@/lib/db";
import { validateBody } from "@/lib/validations";
import { idParam, requireSuperAdmin } from "@/lib/superadmin";
import { announcementSchema, toAnnouncementData } from "@/lib/announcements";

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const caller = await requireSuperAdmin("announcements");
  if (caller instanceof NextResponse) return caller;
  const id = idParam((await params).id);
  if (!id || !(await rawPrisma.announcement.findUnique({ where: { id }, select: { id: true } }))) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const parsed = validateBody(announcementSchema, await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error }, { status: 400 });
  return NextResponse.json(await rawPrisma.announcement.update({ where: { id }, data: toAnnouncementData(parsed.data) }));
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const caller = await requireSuperAdmin("announcements");
  if (caller instanceof NextResponse) return caller;
  const id = idParam((await params).id);
  if (!id) return NextResponse.json({ error: "Not found" }, { status: 404 });
  await rawPrisma.announcement.deleteMany({ where: { id } });
  return NextResponse.json({ success: true });
}
