import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { rawPrisma } from "@/lib/db";
import { validateBody } from "@/lib/validations";
import { idParam, requireRealSuperAdmin } from "@/lib/superadmin";
import { platformAudit } from "@/lib/support";
import { getClientIP } from "@/lib/rate-limit";

const changeSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("allow-changes"), reason: z.string().trim().min(3, "Say why changes are needed").max(300) }),
  z.object({ action: z.literal("view-only") }),
  z.object({ action: z.literal("end") }),
]);

/** PATCH: allow changes (with a reason), go back to view only, or end a support session of your own. */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const caller = await requireRealSuperAdmin();
  if (caller instanceof NextResponse) return caller;
  const id = idParam((await params).id);
  const session = id ? await rawPrisma.supportSession.findUnique({ where: { id } }) : null;
  if (!session || session.superAdminId !== caller.id) return NextResponse.json({ error: "Support session not found" }, { status: 404 });
  const parsed = validateBody(changeSchema, await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const d = parsed.data;
  if (session.endedAt && d.action !== "end") return NextResponse.json({ error: "This support session has ended" }, { status: 409 });

  const data =
    d.action === "allow-changes"
      ? { canWrite: true, reason: [session.reason, d.reason].filter(Boolean).join(" · ") }
      : d.action === "view-only"
      ? { canWrite: false }
      : { endedAt: session.endedAt ?? new Date() };
  const updated = await rawPrisma.supportSession.update({ where: { id: session.id }, data });
  await platformAudit({
    superAdminId: caller.id,
    licenseId: session.licenseId,
    sessionId: session.id,
    action: d.action === "allow-changes" ? "changes allowed" : d.action === "view-only" ? "back to view only" : "support closed",
    detail: d.action === "allow-changes" ? d.reason : null,
    ip: getClientIP(req.headers),
  });
  return NextResponse.json(updated);
}
