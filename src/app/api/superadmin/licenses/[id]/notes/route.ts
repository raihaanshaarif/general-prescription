import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { rawPrisma } from "@/lib/db";
import { validateBody } from "@/lib/validations";
import { idParam, requireSuperAdmin } from "@/lib/superadmin";

/** GET: the platform's notes about a clinic, newest first. Never shown to the clinic. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const caller = await requireSuperAdmin("notes");
  if (caller instanceof NextResponse) return caller;
  const id = idParam((await params).id);
  if (!id) return NextResponse.json({ error: "Invalid clinic" }, { status: 400 });
  const [notes, people] = await Promise.all([
    rawPrisma.clinicNote.findMany({ where: { licenseId: id }, orderBy: { id: "desc" }, take: 200 }),
    rawPrisma.user.findMany({ where: { userType: "superadmin" }, select: { id: true, firstName: true, lastName: true } }),
  ]);
  const who = new Map(people.map((p) => [p.id, `${p.firstName} ${p.lastName}`.trim()]));
  return NextResponse.json(notes.map((n) => ({ ...n, by: n.createdBy ? who.get(n.createdBy) ?? "" : "" })));
}

/** POST {body}: add a note (a call, a promise made, an issue). */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const caller = await requireSuperAdmin("notes");
  if (caller instanceof NextResponse) return caller;
  const id = idParam((await params).id);
  const parsed = validateBody(z.object({ body: z.string().trim().min(1, "Write the note").max(2000) }), await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error }, { status: 400 });
  if (!id || !(await rawPrisma.license.findUnique({ where: { id }, select: { id: true } }))) return NextResponse.json({ error: "Clinic not found" }, { status: 404 });
  const note = await rawPrisma.clinicNote.create({ data: { licenseId: id, body: parsed.data.body, createdBy: caller.id || null } });
  return NextResponse.json(note, { status: 201 });
}
