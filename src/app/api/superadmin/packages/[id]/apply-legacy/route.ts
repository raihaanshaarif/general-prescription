import { NextResponse } from "next/server";
import { rawPrisma } from "@/lib/db";
import { idParam, requireSuperAdmin } from "@/lib/superadmin";
import { applyPackage, legacyClinicIds } from "@/lib/packages";

/**
 * POST: put every clinic still on its terms from before packages existed onto this package,
 * starting today. Each gets a subscription and the package's limits, features and end date.
 */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const caller = await requireSuperAdmin("packages");
  if (caller instanceof NextResponse) return caller;
  const id = idParam((await params).id);
  const pkg = id ? await rawPrisma.package.findUnique({ where: { id }, select: { id: true, name: true } }) : null;
  if (!pkg) return NextResponse.json({ error: "Package not found" }, { status: 404 });
  const ids = await legacyClinicIds();
  for (const licenseId of ids) {
    // No bill: these clinics already had their terms. Add an invoice by hand where one is due.
    await applyPackage(licenseId, { packageId: pkg.id, start: "now", note: "Moved from the terms before packages", invoice: false }, caller.id || null);
  }
  return NextResponse.json({ moved: ids.length, packageName: pkg.name });
}
