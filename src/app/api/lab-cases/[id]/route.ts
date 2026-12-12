import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { canAccessPatient, denyUnlessClinical, isAdmin, isClinicManager } from "@/lib/access";
import { roundCurrency } from "@/lib/ledger-calculations";
import { dateKey } from "@/lib/clinic-time";
import { dayOrNull, labActionSchema, labCaseSchema, toDay } from "@/lib/lab-cases";
import { LabAccountError, recordPayment, refreshCase, type Tx } from "@/lib/lab-accounts";
import { formatCurrency } from "@/lib/utils";

async function load(id: number) {
  const session = await auth();
  if (!session?.user) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  const user = session.user as any;
  const labCase = Number.isInteger(id) ? await prisma.labCase.findUnique({ where: { id } }) : null;
  if (!labCase || !(await canAccessPatient(user, labCase.patientId))) {
    return { error: NextResponse.json({ error: "Not found" }, { status: 404 }) };
  }
  return { user, labCase };
}

const wrong = (msg: string) => NextResponse.json({ error: msg }, { status: 409 });

/**
 * PATCH /api/lab-cases/[id] {action}: move a case along.
 * Anyone at the desk can take work in from the lab (received, or back for a trial); fitting,
 * sending back, remakes and cancelling need a doctor or admin, and so does paying the lab.
 */
export async function PATCH(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const g = await load(parseInt((await props.params).id));
  if (g.error) return g.error;
  const { user, labCase } = g;
  const parsed = labActionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid change" }, { status: 400 });
  const a = parsed.data;

  if (a.action !== "received" && a.action !== "trial") {
    const denied = denyUnlessClinical(user, "change this lab case");
    if (denied) return denied;
  }
  const paying = a.action === "received" && a.payment && a.payment.amount > 0 ? a.payment : null;
  if (paying && !isClinicManager(user)) {
    return NextResponse.json({ error: "Only a doctor or admin can pay the lab" }, { status: 403 });
  }
  const by = Number(user.id) || null;
  const log = (tx: Tx, action: string, extra: { note?: string | null; amount?: number } = {}) =>
    tx.labCaseEvent.create({ data: { caseId: labCase.id, action, note: extra.note || null, amount: extra.amount ?? null, createdBy: by } });

  let change: (tx: Tx) => Promise<unknown>;
  switch (a.action) {
    case "received":
      if (labCase.status !== "sent") return wrong("This case is not at the lab");
      change = async (tx) => {
        const date = toDay(a.date ?? dateKey());
        await tx.labCase.update({ where: { id: labCase.id }, data: { status: "received", receivedDate: date } });
        await log(tx, "received");
        if (paying) {
          await recordPayment(tx, {
            vendorId: labCase.vendorId,
            chamberId: labCase.chamberId,
            date,
            amount: paying.amount,
            method: paying.method,
            reference: paying.reference,
            createdBy: by,
            caseIds: [labCase.id],
          });
        }
      };
      break;
    case "trial":
      if (labCase.status !== "sent") return wrong("This case is not at the lab");
      change = async (tx) => {
        await tx.labCase.update({ where: { id: labCase.id }, data: { status: "trial" } });
        await log(tx, "trial", { note: a.note });
      };
      break;
    case "resend":
      if (labCase.status !== "trial") return wrong("Only work back for a trial can be sent back to the lab");
      change = async (tx) => {
        await tx.labCase.update({ where: { id: labCase.id }, data: { status: "sent", ...(a.dueDate !== undefined && { dueDate: dayOrNull(a.dueDate) }) } });
        await log(tx, "resend", { note: a.note });
      };
      break;
    case "fitted":
      if (!["received", "sent", "trial"].includes(labCase.status)) return wrong("Only work back from the lab can be fitted");
      change = async (tx) => {
        const date = toDay(a.date ?? dateKey());
        await tx.labCase.update({ where: { id: labCase.id }, data: { status: "fitted", fittedDate: date, receivedDate: labCase.receivedDate ?? date } });
        await log(tx, "fitted");
      };
      break;
    case "remake":
      if (labCase.status === "cancelled") return wrong("This case was cancelled");
      change = async (tx) => {
        const charge = roundCurrency(a.charge);
        await tx.labCase.update({
          where: { id: labCase.id },
          data: {
            status: "sent",
            remakeCount: { increment: 1 },
            remakeReason: a.reason,
            receivedDate: null,
            fittedDate: null,
            dueDate: dayOrNull(a.dueDate),
            ...(charge > 0 && { extraCharges: { increment: charge } }),
          },
        });
        await log(tx, "remake", { note: `${a.reason}${charge > 0 ? "" : " (no charge)"}`, ...(charge > 0 && { amount: charge }) });
        if (charge > 0) await refreshCase(tx, labCase.id, by);
      };
      break;
    case "cancel":
      if (labCase.status === "fitted") return wrong("Fitted work cannot be cancelled");
      if (labCase.status === "cancelled") return wrong("This case was already cancelled");
      change = async (tx) => {
        const charge = roundCurrency(a.charge);
        await tx.labCase.update({ where: { id: labCase.id }, data: { status: "cancelled", cancelCharge: charge } });
        await log(tx, "cancelled", { note: [a.reason, charge > 0 ? `The lab still charges ${formatCurrency(charge)}` : "Nothing owed"].filter(Boolean).join(". "), amount: charge || undefined });
        // A payment no longer needed for this case becomes credit with the lab
        await refreshCase(tx, labCase.id, by);
      };
      break;
    case "reopen":
      if (labCase.status !== "cancelled") return wrong("Only a cancelled case can be reopened");
      change = async (tx) => {
        await tx.labCase.update({
          where: { id: labCase.id },
          data: { status: labCase.fittedDate ? "fitted" : labCase.receivedDate ? "received" : "sent", cancelCharge: null },
        });
        await log(tx, "reopened");
        await refreshCase(tx, labCase.id, by);
      };
      break;
  }
  try {
    await prisma.$transaction(change);
  } catch (e) {
    if (e instanceof LabAccountError) return wrong(e.message);
    throw e;
  }
  return NextResponse.json(await prisma.labCase.findUnique({ where: { id: labCase.id } }));
}

/** PUT /api/lab-cases/[id]: correct the details of a case, its price included. */
export async function PUT(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const g = await load(parseInt((await props.params).id));
  if (g.error) return g.error;
  const denied = denyUnlessClinical(g.user, "change this lab case");
  if (denied) return denied;
  const parsed = labCaseSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid lab case" }, { status: 400 });
  const d = parsed.data;
  const old = g.labCase;
  if (d.patientId !== old.patientId) return NextResponse.json({ error: "A lab case cannot move to another patient" }, { status: 400 });
  if (d.dueDate && d.dueDate < d.sentDate) return NextResponse.json({ error: "The due date is before the day it was sent" }, { status: 400 });
  if (d.vendorId !== old.vendorId) {
    if (Number(old.paid) > 0) return NextResponse.json({ error: "This case has payments to its lab. Reverse them before moving it to another lab." }, { status: 409 });
    const vendor = await prisma.labVendor.findUnique({ where: { id: d.vendorId }, select: { id: true } });
    if (!vendor) return NextResponse.json({ error: "Pick the lab" }, { status: 400 });
  }
  const cost = roundCurrency(d.cost);
  const by = Number(g.user.id) || null;

  await prisma.$transaction(async (tx) => {
    await tx.labCase.update({
      where: { id: old.id },
      data: {
        doctorId: d.doctorId,
        vendorId: d.vendorId,
        work: d.work,
        teeth: d.teeth,
        shade: d.shade || null,
        instructions: d.instructions || null,
        cost,
        sentDate: toDay(d.sentDate),
        dueDate: dayOrNull(d.dueDate),
      },
    });
    const changes = [
      Number(old.cost) !== cost && `price ${formatCurrency(Number(old.cost))} → ${formatCurrency(cost)}`,
      d.vendorId !== old.vendorId && "lab",
      d.work !== old.work && "work",
      d.teeth !== old.teeth && "teeth",
    ].filter(Boolean);
    await tx.labCaseEvent.create({ data: { caseId: old.id, action: "edited", note: changes.length ? `Changed ${changes.join(", ")}` : null, createdBy: by } });
    await refreshCase(tx, old.id, by);
  });
  return NextResponse.json(await prisma.labCase.findUnique({ where: { id: old.id } }));
}

/** DELETE: admins only, for a case entered by mistake with nothing paid. Otherwise cancel it. */
export async function DELETE(_req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const g = await load(parseInt((await props.params).id));
  if (g.error) return g.error;
  if (!isAdmin(g.user)) return NextResponse.json({ error: "Only an admin can delete a lab case. Cancel it instead." }, { status: 403 });
  if (Number(g.labCase.paid) > 0) {
    return NextResponse.json({ error: "This case has payments to its lab. Reverse them first, or cancel the case." }, { status: 409 });
  }
  await prisma.labCase.delete({ where: { id: g.labCase.id } });
  return NextResponse.json({ success: true });
}
