import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { bundleVersion, interactionBundle } from "@/lib/drug-interactions-server";

/**
 * GET: the interaction lists, for checking prescriptions in the browser. The browser keeps them and
 * only asks whether they changed (ETag), so writing a prescription sends nothing here.
 */
export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const etag = `"interactions-${await bundleVersion()}"`;
  const headers = { ETag: etag, "Cache-Control": "private, no-cache", "Content-Type": "application/json" };
  if (req.headers.get("if-none-match") === etag) return new NextResponse(null, { status: 304, headers });
  return new NextResponse((await interactionBundle()).body, { headers });
}
