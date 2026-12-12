import { NextRequest, NextResponse } from "next/server";
import { validateBody } from "@/lib/validations";
import { idParam, requireSuperAdmin } from "@/lib/superadmin";
import { applyPackage, applyPackageSchema, PackageError } from "@/lib/packages";

/** POST: put a clinic on a package (new, renewal, upgrade or downgrade). */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const caller = await requireSuperAdmin("packages");
  if (caller instanceof NextResponse) return caller;
  const id = idParam((await params).id);
  if (!id) return NextResponse.json({ error: "Invalid clinic" }, { status: 400 });
  const parsed = validateBody(applyPackageSchema, await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error }, { status: 400 });
  try {
    const { subscription, invoice } = await applyPackage(id, parsed.data, caller.id || null);
    return NextResponse.json(
      { ...subscription, price: Number(subscription.price), invoice: invoice && { id: invoice.id, invoiceNo: invoice.invoiceNo, total: Number(invoice.total), paid: Number(invoice.paid) } },
      { status: 201 }
    );
  } catch (e) {
    if (e instanceof PackageError) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
