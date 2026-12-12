import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isClinicManager } from "@/lib/access";
import { getActiveChamberId } from "@/lib/active-chamber";

export async function GET() {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isClinicManager(session.user as any)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const chamberId = await getActiveChamberId();

  const transactions = await prisma.paymentTransaction.findMany({
    where: chamberId ? { bill: { appointment: { chamberId } } } : {},
    // reversedAt is included so the list can mark reversed payments
    include: {
      bill: {
        select: {
          billNumber: true,
          patient: { select: { id: true, patientNo: true, name: true } },
        },
      },
    },
    orderBy: { paymentDate: "desc" },
    take: 50,
  });

  return NextResponse.json(transactions);
}
