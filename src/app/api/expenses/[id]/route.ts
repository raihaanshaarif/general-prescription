import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isAdmin, isClinicManager } from "@/lib/access";
import { expenseSchema } from "@/lib/expenses";
import { roundCurrency } from "@/lib/ledger-calculations";

async function guard(id: number) {
  const session = await auth();
  if (!session?.user) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  const user = session.user as any;
  if (!isClinicManager(user)) return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  const expense = await prisma.expense.findUnique({ where: { id } });
  if (!expense) return { error: NextResponse.json({ error: "Not found" }, { status: 404 }) };
  // A doctor changes the expenses they entered; an admin changes any
  if (!isAdmin(user) && expense.createdBy !== Number(user.id)) {
    return { error: NextResponse.json({ error: "Only the person who entered it or an admin can change this expense" }, { status: 403 }) };
  }
  return { expense };
}

export async function PUT(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const id = parseInt((await props.params).id);
  const g = await guard(id);
  if (g.error) return g.error;
  const parsed = expenseSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid expense" }, { status: 400 });
  }
  const data = parsed.data;
  const expense = await prisma.expense.update({
    where: { id },
    data: {
      date: new Date(`${data.date}T12:00:00`),
      category: data.category,
      description: data.description,
      amount: roundCurrency(data.amount),
      paymentMethod: data.paymentMethod,
      paidTo: data.paidTo || null,
      reference: data.reference || null,
      ...(data.chamberId !== undefined && { chamberId: data.chamberId }),
    },
  });
  return NextResponse.json(expense);
}

export async function DELETE(_req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const id = parseInt((await props.params).id);
  const g = await guard(id);
  if (g.error) return g.error;
  await prisma.expense.delete({ where: { id } });
  return NextResponse.json({ success: true });
}
