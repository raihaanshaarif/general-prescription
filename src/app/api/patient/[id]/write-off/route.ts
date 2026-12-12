import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/access";
import { lockLedger, syncLedgerTotals, applyWriteOffToBills, PaymentError } from "@/lib/ledger";
import { dateStamp } from "@/lib/clinic-time";

/**
 * POST /api/patient/{id}/write-off
 * Create a write-off for a patient bill
 */
export async function POST(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isAdmin(session.user as any)) {
    return NextResponse.json({ error: "Only an admin can write off a balance" }, { status: 403 });
  }

  const patientId = parseInt(params.id);
  const userId = parseInt((session.user as any).id);

  try {
    const body = await req.json();
    const { totalAmount, reason, category, notes } = body;

    if (typeof totalAmount !== "number" || !(totalAmount > 0)) {
      return NextResponse.json(
        { error: "Write-off amount must be greater than 0" },
        { status: 400 }
      );
    }

    if (!reason || reason.trim().length === 0) {
      return NextResponse.json(
        { error: "Reason is required" },
        { status: 400 }
      );
    }

    if (!category || !["bad-debt", "insurance-rejection", "professional-courtesy", "other"].includes(category)) {
      return NextResponse.json(
        { error: "Invalid category" },
        { status: 400 }
      );
    }

    // Get patient ledger
    const ledger = await prisma.patientLedger.findUnique({
      where: { patientId },
    });

    if (!ledger) {
      return NextResponse.json(
        { error: "Patient ledger not found" },
        { status: 404 }
      );
    }

    // Generate write-off number
    const lastWriteOff = await prisma.writeOff.findFirst({
      orderBy: { id: "desc" },
      select: { writeOffNumber: true },
    });

    let writeOffNumber = `WO-${dateStamp()}-001`;
    if (lastWriteOff) {
      const lastNum = parseInt(lastWriteOff.writeOffNumber.split("-")[2]);
      writeOffNumber = `WO-${dateStamp()}-${String(lastNum + 1).padStart(3, "0")}`;
    }

    const writeOff = await prisma.$transaction(async (tx) => {
      const current = await lockLedger(tx, ledger.id);
      if (totalAmount > Number(current.totalDueAmount)) {
        throw new PaymentError("Write-off amount exceeds the patient's due amount");
      }
      const created = await tx.writeOff.create({
        data: {
          writeOffNumber,
          ledgerId: ledger.id,
          patientId,
          totalAmount,
          reason,
          category,
          notes: notes || null,
          requestedBy: userId,
          approvedBy: userId,
          approvedAt: new Date(),
        },
      });
      // Take it off the bills themselves, oldest first, so every due figure agrees
      await applyWriteOffToBills(tx, { ledgerId: ledger.id, patientId, amount: totalAmount, writeOffNumber, reason, userId });
      await syncLedgerTotals(tx, ledger.id);
      return created;
    });

    return NextResponse.json({
      success: true,
      writeOff: {
        id: writeOff.id,
        writeOffNumber: writeOff.writeOffNumber,
        totalAmount: writeOff.totalAmount,
        reason: writeOff.reason,
        category: writeOff.category,
        createdAt: writeOff.createdAt,
      },
    });
  } catch (error) {
    if (error instanceof PaymentError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Error creating write-off:", error);
    return NextResponse.json(
      { error: "Failed to create write-off" },
      { status: 500 }
    );
  }
}
