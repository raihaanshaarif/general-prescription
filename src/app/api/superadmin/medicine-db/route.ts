import { NextRequest, NextResponse } from "next/server";
import { rawPrisma } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/superadmin";
import { currentImport } from "@/lib/medicine-db";

const STUCK_MS = 15 * 60_000;

/** GET: what is loaded now, and how the latest import is going. */
export async function GET() {
  const caller = await requireSuperAdmin("medicines");
  if (caller instanceof NextResponse) return caller;
  let latest = await rawPrisma.drugImport.findFirst({ orderBy: { id: "desc" } });
  // An import cut short by a restart would otherwise look as if it were still going
  if (latest && ["uploading", "running"].includes(latest.status) && Date.now() - latest.createdAt.getTime() > STUCK_MS) {
    await rawPrisma.drugBrand.deleteMany({ where: { importId: latest.id } });
    latest = await rawPrisma.drugImport.update({ where: { id: latest.id }, data: { status: "failed", error: "The import was interrupted. Please import the file again.", finishedAt: new Date() } });
  }
  const current = await currentImport();
  const [generics, makers] = current
    ? await Promise.all([
        rawPrisma.drugBrand.findMany({ where: { importId: current.id }, distinct: ["genericName"], select: { genericName: true } }).then((r) => r.length),
        rawPrisma.drugBrand.findMany({ where: { importId: current.id }, distinct: ["manufacturer"], select: { manufacturer: true } }).then((r) => r.length),
      ])
    : [0, 0];
  return NextResponse.json({ current: current && { ...current, generics, manufacturers: makers }, latest });
}

/** POST {fileName}: start an import. The file follows in pieces (PUT [id]), then POST [id] loads it. */
export async function POST(req: NextRequest) {
  const caller = await requireSuperAdmin("medicines");
  if (caller instanceof NextResponse) return caller;
  const busy = await rawPrisma.drugImport.findFirst({ where: { status: "running", createdAt: { gt: new Date(Date.now() - STUCK_MS) } } });
  if (busy) return NextResponse.json({ error: "An import is already running. Wait for it to finish." }, { status: 409 });
  const body = await req.json().catch(() => null);
  const fileName = typeof body?.fileName === "string" ? body.fileName.slice(0, 200) : null;
  const created = await rawPrisma.drugImport.create({ data: { fileName, createdBy: caller.id || null } });
  return NextResponse.json({ id: created.id }, { status: 201 });
}
