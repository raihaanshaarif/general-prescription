import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { checkLicense } from "@/lib/license-check";

/** The signed-in user's clinic license. Nobody else's: the clinic comes from the session. */
export async function GET() {
  const session = await auth();
  const licenseId = Number((session?.user as { licenseId?: unknown } | undefined)?.licenseId);
  if (!Number.isInteger(licenseId) || licenseId <= 0) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json(await checkLicense(licenseId));
}
