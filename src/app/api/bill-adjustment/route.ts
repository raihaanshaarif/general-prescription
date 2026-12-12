import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { denyUnlessClinical, isAdmin } from "@/lib/access";

/**
 * GET /api/bill-adjustment?status=pending|decided&patientId=
 * Discount, waiver and correction requests. An admin sees the clinic's; a doctor sees the
 * ones they asked for. `canDecide` says whether this user may approve or reject each one.
 */
export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const user = session.user as any;
  const notAllowed = denyUnlessClinical(user, "see bill adjustments");
  if (notAllowed) return notAllowed;

  const me = parseInt(user.id);
  const admin = isAdmin(user);
  const decided = req.nextUrl.searchParams.get("status") === "decided";
  const patientId = Number(req.nextUrl.searchParams.get("patientId")) || undefined;

  const rows = await prisma.billAdjustment.findMany({
    where: {
      // Write-offs have their own record; these are the requests
      adjustmentType: { not: "write-off" },
      status: decided ? { in: ["approved", "rejected"] } : "pending",
      ...(patientId ? { patientId } : {}),
      ...(admin ? {} : { requestedBy: me }),
    },
    orderBy: decided ? [{ approvedAt: "desc" }, { id: "desc" }] : [{ requestedAt: "asc" }, { id: "asc" }],
    take: decided ? 50 : 200,
    include: {
      bill: { select: { billNumber: true, treatmentDescription: true, netAmount: true, dueAmount: true } },
      patient: { select: { id: true, name: true, patientNo: true } },
    },
  });
  const people = await prisma.user.findMany({
    where: { id: { in: Array.from(new Set(rows.flatMap((r) => [r.requestedBy, r.approvedBy]).filter((x): x is number => !!x))) } },
    select: { id: true, firstName: true, lastName: true },
  });
  const who = new Map(people.map((p) => [p.id, `${p.firstName} ${p.lastName}`.trim()]));

  return NextResponse.json(
    rows.map((r) => ({
      id: r.id,
      adjustmentNumber: r.adjustmentNumber,
      type: r.adjustmentType,
      amount: Number(r.adjustmentAmount),
      reason: r.adjustmentReason,
      status: r.status,
      requestedAt: r.requestedAt,
      requestedBy: who.get(r.requestedBy) ?? "",
      decidedAt: r.approvedAt,
      decidedBy: r.approvedBy ? who.get(r.approvedBy) ?? "" : "",
      decisionNote: r.approvalNotes,
      patient: r.patient,
      bill: { number: r.bill.billNumber, description: r.bill.treatmentDescription, net: Number(r.bill.netAmount), due: Number(r.bill.dueAmount) },
      canDecide: admin && r.status === "pending" && r.requestedBy !== me,
    }))
  );
}
