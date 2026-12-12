import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { validateBody, createChamberSchema } from "@/lib/validations";
import { sanitizeHtml } from "@/lib/sanitize-html";
import { licenseLimitProblem } from "@/lib/license-check";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = session.user as any;
  const { searchParams } = new URL(req.url);
  const doctorId = searchParams.get("doctorId");

  // If filtering by doctor, return only their assigned chambers
  if (doctorId) {
    const links = await prisma.doctorChamber.findMany({
      where: { doctorId: parseInt(doctorId) },
      include: { chamber: true },
    });
    return NextResponse.json(links.map((l) => l.chamber));
  }

  // For doctors, only return their assigned chambers
  if (user.userType === "doctor") {
    const links = await prisma.doctorChamber.findMany({
      where: { doctorId: user.id },
      include: { chamber: true },
    });
    return NextResponse.json(links.map((l) => l.chamber));
  }

  // Admin sees all chambers
  const chambers = await prisma.chamber.findMany({
    include: {
      _count: { select: { doctorChambers: true, appointments: true } },
    },
    orderBy: [{ isDefault: "desc" }, { name: "asc" }],
  });
  return NextResponse.json(chambers);
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = session.user as any;
  if (user.userType !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();

  const validation = validateBody(createChamberSchema, body);
  if (!validation.success) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }
  const data = validation.data;

  const overLimit = await licenseLimitProblem("chambers");
  if (overLimit) return NextResponse.json({ error: overLimit }, { status: 403 });

  try {
    // If marking as default, unset existing defaults
    if (data.isDefault) {
      await prisma.chamber.updateMany({
        where: { isDefault: true },
        data: { isDefault: false },
      });
    }

    // An admin who also sees patients works at the chambers they open: link them as its doctor
    // so they can be booked there (a new clinic's admin starts with no chamber at all).
    const linkCreator = user.practicesAsDoctor === true;
    const chamber = await prisma.$transaction(async (tx) => {
      const created = await tx.chamber.create({
        data: {
          name: data.name,
          address: data.address || null,
          phone: data.phone || null,
          printHeaderLeft: sanitizeHtml(data.printHeaderLeft) || null,
          printHeaderRight: sanitizeHtml(data.printHeaderRight) || null,
          printFooter: sanitizeHtml(data.printFooter) || null,
          printHeaderDisabled: data.printHeaderDisabled,
          printHeaderHeight: data.printHeaderHeight ?? null,
          isDefault: data.isDefault,
        },
      });
      if (linkCreator) await tx.doctorChamber.create({ data: { doctorId: Number(user.id), chamberId: created.id } });
      return created;
    });

    return NextResponse.json(chamber, { status: 201 });
  } catch (err: any) {
    console.error("Failed to create chamber:", err);
    return NextResponse.json(
      { error: "Failed to create chamber" },
      { status: 500 }
    );
  }
}
