import { NextRequest, NextResponse } from "next/server";
import { validateBody } from "@/lib/validations";
import { idParam, requireSuperAdmin } from "@/lib/superadmin";
import { BillingError, reasonSchema, voidInvoice } from "@/lib/platform-billing";

/** PATCH {reason}: void an invoice issued by mistake. Anything paid on it becomes the clinic's credit. */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const caller = await requireSuperAdmin("billing");
  if (caller instanceof NextResponse) return caller;
  const id = idParam((await params).id);
  const parsed = validateBody(reasonSchema, await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error }, { status: 400 });
  try {
    const done = id ? await voidInvoice(id, parsed.data.reason) : null;
    if (!done) return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    return NextResponse.json({ ...done, total: Number(done.total), paid: Number(done.paid) });
  } catch (e) {
    if (e instanceof BillingError) return NextResponse.json({ error: e.message }, { status: 409 });
    throw e;
  }
}
