import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { rawPrisma } from "@/lib/db";

/** GET: one medicine with every field of the file. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const id = Number((await params).id);
  const drug = Number.isInteger(id) ? await rawPrisma.drugBrand.findUnique({ where: { id }, omit: { importId: true } }) : null;
  if (!drug) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(drug);
}
