import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";

export async function POST(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = session.user as any;
  if (user.userType !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const { doctorIds } = body; // array of doctor ids to assign
  const chamberId = parseInt(params.id);

  const wanted: number[] = Array.isArray(doctorIds)
    ? Array.from(new Set(doctorIds.map((d: unknown) => parseInt(String(d), 10)).filter(Number.isInteger)))
    : [];

  // Only remove the doctors who were unticked: each remaining link holds that
  // doctor's own print layout for this chamber, which must survive a save.
  await prisma.doctorChamber.deleteMany({ where: { chamberId, doctorId: { notIn: wanted } } });
  if (wanted.length > 0) {
    await prisma.doctorChamber.createMany({
      data: wanted.map((doctorId) => ({ chamberId, doctorId })),
      skipDuplicates: true,
    });
  }

  return NextResponse.json({ success: true });
}
