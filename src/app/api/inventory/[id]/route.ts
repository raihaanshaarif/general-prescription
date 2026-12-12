import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isAdmin, isClinicManager } from "@/lib/access";
import { getActiveChamberId } from "@/lib/active-chamber";
import { validateBody, createInventoryItemSchema } from "@/lib/validations";

const updateInventoryItemSchema = createInventoryItemSchema
  .extend({ storeId: createInventoryItemSchema.shape.categoryId })
  .partial();

/**
 * Loads the item if the user may change it: admins any item, doctors only items in their
 * active chamber. Returns a response to send instead when they may not.
 */
async function findEditableItem(params: { id: string }) {
  const session = await auth();
  if (!session?.user) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  const user = session.user as any;
  if (!isClinicManager(user)) {
    return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  const id = Number(params.id);
  if (!Number.isInteger(id)) {
    return { error: NextResponse.json({ error: "Invalid id" }, { status: 400 }) };
  }
  const item = await prisma.inventoryItem.findUnique({ where: { id }, select: { id: true, chamberId: true } });
  const chamberId = await getActiveChamberId();
  if (!item || (!isAdmin(user) && item.chamberId !== chamberId)) {
    return { error: NextResponse.json({ error: "Not found" }, { status: 404 }) };
  }
  return { item };
}

export async function PUT(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const { item, error } = await findEditableItem(params);
  if (error) return error;

  const validation = validateBody(updateInventoryItemSchema, await req.json());
  if (!validation.success) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }
  const data = validation.data;

  const updated = await prisma.inventoryItem.update({
    where: { id: item.id },
    data: {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.quantity !== undefined && { quantity: data.quantity }),
      ...(data.price !== undefined && { price: data.price }),
      ...(data.unit !== undefined && { unit: data.unit || null }),
      ...(data.description !== undefined && { description: data.description || null }),
      ...(data.categoryId !== undefined && { categoryId: data.categoryId ?? null }),
      ...(data.storeId !== undefined && { storeId: data.storeId ?? null }),
      ...(data.supplierId !== undefined && { supplierId: data.supplierId ?? null }),
    },
  });

  return NextResponse.json(updated);
}

export async function DELETE(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const { item, error } = await findEditableItem(params);
  if (error) return error;

  try {
    await prisma.inventoryItem.delete({ where: { id: item.id } });
  } catch {
    // Items with issued stock are referenced by those records and can't be removed.
    return NextResponse.json({ error: "This item has issued stock and can't be deleted" }, { status: 409 });
  }
  return NextResponse.json({ success: true });
}
