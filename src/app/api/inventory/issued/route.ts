import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isClinicManager } from "@/lib/access";
import { getActiveChamberId } from "@/lib/active-chamber";
import { validateBody, issueStockSchema } from "@/lib/validations";

export async function GET() {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isClinicManager(session.user as any)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const chamberId = await getActiveChamberId();

  const issued = await prisma.stockIssued.findMany({
    where: chamberId ? { chamberId } : {},
    include: { item: true },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return NextResponse.json(issued);
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isClinicManager(session.user as any)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const user = session.user as any;
  const body = await req.json();
  const activeChamberId = await getActiveChamberId();

  const validation = validateBody(issueStockSchema, body);
  if (!validation.success) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }
  const data = validation.data;

  try {
    // Check stock availability
    const item = await prisma.inventoryItem.findUnique({
      where: { id: data.itemId },
    });

    if (!item) {
      return NextResponse.json({ error: "Item not found" }, { status: 404 });
    }

    if (item.quantity < data.quantity) {
      return NextResponse.json(
        { error: `Insufficient stock. Available: ${item.quantity}` },
        { status: 400 }
      );
    }

    // Deduct from stock
    await prisma.inventoryItem.update({
      where: { id: item.id },
      data: { quantity: item.quantity - data.quantity },
    });

    // Create issued record
    const issued = await prisma.stockIssued.create({
      data: {
        itemId: item.id,
        chamberId: activeChamberId,
        quantity: data.quantity,
        reason: data.reason || null,
        issuedTo: data.issuedTo || null,
        issuedBy: user.id,
      },
    });

    return NextResponse.json(issued, { status: 201 });
  } catch (err: any) {
    if (err.message?.includes("Insufficient stock") || err.message?.includes("Item not found")) {
      throw err;
    }
    console.error("Failed to issue stock:", err);
    return NextResponse.json(
      { error: "Failed to issue stock" },
      { status: 500 }
    );
  }
}
