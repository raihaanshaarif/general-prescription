import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isClinicManager } from "@/lib/access";
import { getActiveChamberId } from "@/lib/active-chamber";
import { expenseSchema } from "@/lib/expenses";
import { roundCurrency } from "@/lib/ledger-calculations";

/** POST /api/expenses: record an expense. Admins and doctors only, like the rest of Finance. */
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isClinicManager(session.user as any)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const parsed = expenseSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid expense" }, { status: 400 });
  }
  const data = parsed.data;
  const expense = await prisma.expense.create({
    data: {
      date: new Date(`${data.date}T12:00:00`),
      category: data.category,
      description: data.description,
      amount: roundCurrency(data.amount),
      paymentMethod: data.paymentMethod,
      paidTo: data.paidTo || null,
      reference: data.reference || null,
      // null means the whole clinic; left out means the chamber the user is working in
      chamberId: data.chamberId === undefined ? ((await getActiveChamberId()) ?? null) : data.chamberId,
      createdBy: Number((session.user as any).id) || null,
    },
  });
  return NextResponse.json(expense, { status: 201 });
}
