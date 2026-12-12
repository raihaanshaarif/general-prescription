import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { patientsWithPhone } from "@/lib/patient-duplicates";

/**
 * GET ?phone=: the clinic's patients who already have this phone number, for the registration
 * form's warning. Name, patient number, gender and age only.
 */
export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(await patientsWithPhone(req.nextUrl.searchParams.get("phone")));
}
