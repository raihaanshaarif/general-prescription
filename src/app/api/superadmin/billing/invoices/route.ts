import { NextRequest, NextResponse } from "next/server";
import { rawPrisma } from "@/lib/db";
import { validateBody } from "@/lib/validations";
import { requireSuperAdmin } from "@/lib/superadmin";
import { BillingError, createInvoice, invoiceSchema } from "@/lib/platform-billing";

/** POST: bill a clinic for something other than a package (setup, training, extra users...). */
export async function POST(req: NextRequest) {
  const caller = await requireSuperAdmin("billing");
  if (caller instanceof NextResponse) return caller;
  const parsed = validateBody(invoiceSchema, await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error }, { status: 400 });
  if (!(await rawPrisma.license.findUnique({ where: { id: parsed.data.licenseId }, select: { id: true } }))) {
    return NextResponse.json({ error: "Clinic not found" }, { status: 404 });
  }
  try {
    const inv = await createInvoice(parsed.data, caller.id || null);
    return NextResponse.json({ ...inv, total: Number(inv.total), paid: Number(inv.paid) }, { status: 201 });
  } catch (e) {
    if (e instanceof BillingError) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
