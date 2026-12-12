import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isClinicManager } from "@/lib/access";
import { getActiveChamberId } from "@/lib/active-chamber";
import { validateBody, createInventoryItemSchema } from "@/lib/validations";

export async function GET() {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isClinicManager(session.user as any)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const chamberId = await getActiveChamberId();

  const items = await prisma.inventoryItem.findMany({
    where: chamberId ? { chamberId } : {},
    include: {
      category: true,
      store: true,
      supplier: true,
      chamber: true,
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(items);
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isClinicManager(session.user as any)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const activeChamberId = await getActiveChamberId();

  const validation = validateBody(createInventoryItemSchema, body);
  if (!validation.success) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }
  const data = validation.data;

  try {
    const item = await prisma.inventoryItem.create({
      data: {
        name: data.name,
        chamberId: activeChamberId,
        categoryId: data.categoryId ?? null,
        supplierId: data.supplierId ?? null,
        quantity: data.quantity,
        unit: data.unit || null,
        price: data.price,
        description: data.description || null,
      },
    });

    return NextResponse.json(item, { status: 201 });
  } catch (err: any) {
    console.error("Failed to create inventory item:", err);
    return NextResponse.json(
      { error: "Failed to create inventory item" },
      { status: 500 }
    );
  }
}
