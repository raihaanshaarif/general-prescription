import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { rawPrisma } from "@/lib/db";
import { currentImport } from "@/lib/medicine-db";
import { pack } from "@/lib/medicine-index";

// Built once per import and kept: every browser gets the same text
let built: { v: number; body: string } | null = null;

/**
 * GET: the whole medicine list in compact form, for searching in the browser. The browser keeps
 * it and only asks whether it changed (ETag = the import's number), so after the first download
 * this answers "not modified" until the super admin imports a new file.
 */
export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const current = await currentImport();
  const v = current?.id ?? 0;
  const etag = `"medicines-${v}"`;
  const headers = { ETag: etag, "Cache-Control": "private, no-cache", "Content-Type": "application/json" };
  if (req.headers.get("if-none-match") === etag) return new NextResponse(null, { status: 304, headers });
  if (!built || built.v !== v) {
    const rows = current
      ? await rawPrisma.drugBrand.findMany({
          where: { importId: current.id },
          select: { id: true, fullName: true, genericName: true, strength: true, dosageForm: true, manufacturer: true },
          orderBy: { id: "asc" },
        })
      : [];
    built = { v, body: JSON.stringify(pack(v, rows)) };
  }
  return new NextResponse(built.body, { headers });
}
