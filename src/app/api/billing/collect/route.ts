import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { denyPatientAccess } from "@/lib/access";
import { getActiveChamberId } from "@/lib/active-chamber";
import { validateBody, collectDueSchema } from "@/lib/validations";
import { billStatusFromDue, roundCurrency } from "@/lib/ledger-calculations";
import { lockLedger, syncLedgerTotals, PaymentError } from "@/lib/ledger";
import { dateStamp } from "@/lib/clinic-time";

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const activeChamberId = await getActiveChamberId();

  const validation = validateBody(collectDueSchema, body);
  if (!validation.success) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }
  const data = validation.data;
  const denied = await denyPatientAccess(req, session.user as any, { patientId: data.patientId });
  if (denied) return denied;

  try {
    const result = await prisma.$transaction(async (tx) => {
      const ledger = await tx.patientLedger.upsert({
        where: { patientId: data.patientId },
        update: {},
        create: { patientId: data.patientId },
      });
      await lockLedger(tx, ledger.id);

      // Read bills only after the ledger lock, so a concurrent collection can't pay the same due twice.
      const bills = await tx.bill.findMany({
        where: {
          patientId: data.patientId,
          billStatus: { in: ["open", "partial"] },
        },
        orderBy: { createdAt: "asc" },
      });
      if (bills.length === 0) throw new PaymentError("No outstanding dues for this patient");

      let remaining = roundCurrency(data.amount);
      const transactions: { billId: number; amount: number }[] = [];

      for (const bill of bills) {
        if (remaining <= 0) break;

        const payForThisBill = roundCurrency(Math.min(remaining, Number(bill.dueAmount)));
        if (payForThisBill <= 0) continue;
        const newPaidAmount = roundCurrency(Number(bill.paidAmount) + payForThisBill);

        await tx.bill.update({
          where: { id: bill.id },
          data: {
            paidAmount: newPaidAmount,
            dueAmount: roundCurrency(Number(bill.dueAmount) - payForThisBill),
            billStatus: billStatusFromDue(Number(bill.netAmount), roundCurrency(Number(bill.dueAmount) - payForThisBill)),
          },
        });

        const receiptNumber = `RCP-${dateStamp()}-${bill.id}-${Date.now()}`;
        await tx.paymentTransaction.create({
          data: {
            receiptNumber,
            billId: bill.id,
            patientId: bill.patientId,
            ledgerId: ledger.id,
            amount: payForThisBill,
            paymentMethod: data.paymentMethod || "Cash",
            paymentDate: new Date(),
            note: `Due collection - ${new Date().toLocaleDateString("en-GB")}`,
            recordedBy: parseInt((session.user as any).id),
          },
        });

        transactions.push({ billId: bill.id, amount: payForThisBill });
        remaining = roundCurrency(remaining - payForThisBill);
      }

      const updated = await syncLedgerTotals(tx, ledger.id);
      return { remaining, transactions, totalDueAmount: updated.totalDueAmount };
    });

    return NextResponse.json({
      success: true,
      collected: data.amount - result.remaining,
      transactions: result.transactions,
      remainingDue: result.totalDueAmount,
    });
  } catch (err: any) {
    if (err instanceof PaymentError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("Failed to collect due:", err);
    return NextResponse.json(
      { error: "Failed to collect due" },
      { status: 500 }
    );
  }
}
