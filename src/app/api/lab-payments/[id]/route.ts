import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/access";
import { reverseSchema } from "@/lib/lab-vendors";
import { LabAccountError, reversePayment } from "@/lib/lab-accounts";

/** PATCH /api/lab-payments/[id] {reason}: reverse a payment entered by mistake. Admins only; the record stays. */
export async function PATCH(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const user = session.user as any;
  if (!isAdmin(user)) return NextResponse.json({ error: "Only an admin can reverse a lab payment" }, { status: 403 });
  const parsed = reverseSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Say why" }, { status: 400 });
  const id = Number((await props.params).id);
  try {
    const done = Number.isInteger(id) ? await prisma.$transaction((tx) => reversePayment(tx, id, Number(user.id) || null, parsed.data.reason)) : null;
    if (!done) return NextResponse.json({ error: "Payment not found" }, { status: 404 });
    return NextResponse.json(done);
  } catch (e) {
    if (e instanceof LabAccountError) return NextResponse.json({ error: e.message }, { status: 409 });
    throw e;
  }
}
