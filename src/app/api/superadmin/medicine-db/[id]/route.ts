import { NextRequest, NextResponse } from "next/server";
import { promises as fs } from "node:fs";
import { rawPrisma } from "@/lib/db";
import { idParam, requireSuperAdmin } from "@/lib/superadmin";
import { runImport, uploadPath } from "@/lib/medicine-db";
import { platformAudit } from "@/lib/support";

const MAX_BYTES = 400 * 1024 * 1024;

async function load(idText: string) {
  const caller = await requireSuperAdmin("medicines");
  if (caller instanceof NextResponse) return { error: caller };
  const id = idParam(idText);
  const job = id ? await rawPrisma.drugImport.findUnique({ where: { id } }) : null;
  if (!job) return { error: NextResponse.json({ error: "Import not found" }, { status: 404 }) };
  return { caller, job };
}

/**
 * PUT ?offset=<bytes so far>: the next piece of the (gzipped) file. The offset must be where the
 * file stands, so a piece sent twice after a network hiccup is not added twice.
 */
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await load((await params).id);
  if (g.error) return g.error;
  if (g.job.status !== "uploading") return NextResponse.json({ error: "This import is no longer taking the file" }, { status: 409 });
  const path = uploadPath(g.job.id);
  const size = await fs.stat(path).then((s) => s.size, () => 0);
  const offset = Number(req.nextUrl.searchParams.get("offset"));
  const piece = Buffer.from(await req.arrayBuffer());
  if (offset + piece.length === size && offset < size) return NextResponse.json({ size }); // this piece already arrived
  if (offset !== size) return NextResponse.json({ error: "Pieces arrived out of order", size }, { status: 409 });
  if (size + piece.length > MAX_BYTES) return NextResponse.json({ error: "The file is too large" }, { status: 413 });
  await fs.appendFile(path, piece);
  return NextResponse.json({ size: size + piece.length });
}

/** POST: the whole file has arrived; load it. Returns at once; GET /api/superadmin/medicine-db shows progress. */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await load((await params).id);
  if (g.error) return g.error;
  if (g.job.status !== "uploading") return NextResponse.json({ error: "This import was already started" }, { status: 409 });
  await rawPrisma.drugImport.update({ where: { id: g.job.id }, data: { status: "running" } });
  await platformAudit({ superAdminId: g.caller.id || null, action: `medicine database import started: ${g.job.fileName ?? "file"}` });
  // Not awaited: loading takes a minute or so, longer than a request should stay open
  void runImport(g.job.id);
  return NextResponse.json({ started: true });
}
