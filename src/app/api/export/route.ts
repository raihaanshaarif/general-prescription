import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { audit } from "@/lib/access";
import { clinicExportStream, exportResponse } from "@/lib/clinic-export";

/** A clinic admin downloads their own clinic's data. The clinic comes from the session. */
export async function GET() {
  const session = await auth();
  const user = session?.user as { id?: unknown; userType?: string; licenseId?: unknown } | undefined;
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const licenseId = Number(user.licenseId);
  if (user.userType !== "admin" || !Number.isInteger(licenseId) || licenseId <= 0) {
    return NextResponse.json({ error: "Only a clinic admin can download the clinic's data" }, { status: 403 });
  }

  const file = await clinicExportStream(licenseId);
  if (!file) return NextResponse.json({ error: "Clinic not found" }, { status: 404 });
  await audit({ user, action: "export clinic data" });
  return exportResponse(file);
}
