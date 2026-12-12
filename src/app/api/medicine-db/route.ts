import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { sameGeneric, searchDrugs } from "@/lib/medicine-db";

/**
 * GET ?q=napa 500  or  ?generic=Paracetamol[&strength=500mg&form=Tablet]: the medicine database, for every signed-in user.
 * Read-only: only the super admin's import changes it.
 */
export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const sp = req.nextUrl.searchParams;
  const generic = sp.get("generic");
  if (generic) return NextResponse.json(await sameGeneric(generic, sp.get("strength"), sp.get("form")));
  return NextResponse.json(await searchDrugs(sp.get("q") ?? "", Number(sp.get("take")) || 20));
}
