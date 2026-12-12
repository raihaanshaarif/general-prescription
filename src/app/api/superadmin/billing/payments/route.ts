import { NextRequest, NextResponse } from "next/server";
import { rawPrisma } from "@/lib/db";
import { validateBody } from "@/lib/validations";
import { requireSuperAdmin } from "@/lib/superadmin";
import { paymentSchema, recordPayment } from "@/lib/platform-billing";

/** POST: money a clinic paid. Pays the chosen invoices first, then the oldest; extra is credit. */
export async function POST(req: NextRequest) {
  const caller = await requireSuperAdmin("billing");
  if (caller instanceof NextResponse) return caller;
  const parsed = validateBody(paymentSchema, await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error }, { status: 400 });
  if (!(await rawPrisma.license.findUnique({ where: { id: parsed.data.licenseId }, select: { id: true } }))) {
    return NextResponse.json({ error: "Clinic not found" }, { status: 404 });
  }
  const p = await recordPayment(parsed.data, caller.id || null);
  return NextResponse.json({ ...p, amount: Number(p.amount), allocated: Number(p.allocated) }, { status: 201 });
}
