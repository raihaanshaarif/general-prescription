import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { sanitizeHtml } from "@/lib/sanitize-html";
import { validateBody, updateChamberSchema } from "@/lib/validations";

export async function GET(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const chamber = await prisma.chamber.findUnique({
    where: { id: parseInt(params.id) },
    include: {
      // Only what the chamber screens show. Never the whole user row: it holds the password hash.
      doctorChambers: {
        select: {
          doctorId: true,
          doctor: { select: { id: true, firstName: true, lastName: true, designation: true } },
        },
      },
    },
  });

  if (!chamber) {
    return NextResponse.json({ error: "Chamber not found" }, { status: 404 });
  }

  return NextResponse.json(chamber);
}

export async function PUT(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = session.user as any;
  if (user.userType !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const validation = validateBody(updateChamberSchema, await req.json().catch(() => null));
  if (!validation.success) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }
  const body = validation.data;
  const id = parseInt(params.id);

  // Handle default toggle
  if (body.isDefault) {
    await prisma.chamber.updateMany({
      where: { isDefault: true, NOT: { id } },
      data: { isDefault: false },
    });
  }

  const chamber = await prisma.chamber.update({
    where: { id },
    data: {
      ...(body.name !== undefined && { name: body.name }),
      ...(body.address !== undefined && { address: body.address }),
      ...(body.phone !== undefined && { phone: body.phone }),
      ...(body.printHeaderLeft !== undefined && { printHeaderLeft: sanitizeHtml(body.printHeaderLeft) }),
      ...(body.printHeaderRight !== undefined && { printHeaderRight: sanitizeHtml(body.printHeaderRight) }),
      ...(body.printFooter !== undefined && { printFooter: sanitizeHtml(body.printFooter) }),
      ...(body.printHeaderDisabled !== undefined && { printHeaderDisabled: body.printHeaderDisabled }),
      ...(body.printHeaderHeight !== undefined && { printHeaderHeight: body.printHeaderHeight }),
      ...(body.isDefault !== undefined && { isDefault: body.isDefault }),
      ...(body.ownerId !== undefined && { ownerId: body.ownerId ?? null }),
    },
  });

  return NextResponse.json(chamber);
}

export async function DELETE(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = session.user as any;
  if (user.userType !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const id = parseInt(params.id);
  const chamber = await prisma.chamber.findUnique({
    where: { id },
    select: {
      _count: { select: { appointments: true, inventoryItems: true, stockIssued: true } },
    },
  });
  if (!chamber) return NextResponse.json({ error: "Chamber not found" }, { status: 404 });

  // Patient visits and money records must keep the chamber they happened in
  const c = chamber._count;
  if (c.appointments > 0) {
    return NextResponse.json(
      { error: `This chamber has ${c.appointments} appointment${c.appointments === 1 ? "" : "s"} and can't be deleted. Remove its doctors and staff instead, so nobody can work there.` },
      { status: 409 }
    );
  }
  if (c.inventoryItems + c.stockIssued > 0) {
    return NextResponse.json({ error: "This chamber has inventory records and can't be deleted." }, { status: 409 });
  }

  await prisma.chamber.delete({ where: { id } });

  return NextResponse.json({ success: true });
}
