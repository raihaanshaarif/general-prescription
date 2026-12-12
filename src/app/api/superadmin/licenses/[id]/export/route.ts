import { NextRequest, NextResponse } from "next/server";
import { clinicExportStream, exportResponse } from "@/lib/clinic-export";
import { idParam, requireSuperAdmin } from "@/lib/superadmin";

/** The super admin downloads any clinic's data, e.g. for a clinic that is leaving. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const caller = await requireSuperAdmin("clinicsEdit");
  if (caller instanceof NextResponse) return caller;
  const id = idParam((await params).id);
  if (!id) return NextResponse.json({ error: "Invalid clinic" }, { status: 400 });

  const file = await clinicExportStream(id);
  if (!file) return NextResponse.json({ error: "Clinic not found" }, { status: 404 });
  return exportResponse(file);
}
