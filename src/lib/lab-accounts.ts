import { Prisma } from "@prisma/client";
import { prisma, rawPrisma } from "@/lib/db";

/**
 * What the clinic owes its labs, and what it has paid them.
 *
 * Every case has a `payable` (what the lab is owed for it) and a `paid` (the sum of the payment
 * parts applied to it). A payment to a lab is applied to that lab's unpaid cases, oldest first
 * (or the cases chosen when paying first); whatever is left over is credit with the lab and is
 * applied to the next cases as they are sent. A lab cost is an expense when it is paid, so the
 * Expense report counts payments, and what is still owed shows as dues.
 *
 * All changes for one lab run under one lock, so two payments or a payment and an edit at the
 * same moment queue up instead of applying the same credit twice.
 */

export type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

export const LAB_PAYMENT_METHODS = ["Cash", "MobileBanking", "Bank", "Card", "Check"] as const;
export const METHOD_LABEL: Record<string, string> = { MobileBanking: "Mobile Banking", Check: "Cheque", Bank: "Bank transfer" };

/** Money as whole paisa, so sums never pick up floating-point dust. */
const paisa = (v: Prisma.Decimal | number | string | null | undefined) => Math.round(Number(v ?? 0) * 100);
const taka = (p: number) => new Prisma.Decimal(p).dividedBy(100);

export async function lockVendor(tx: Tx, vendorId: number) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('lab-vendor', ${vendorId}::bigint))`;
}

/** What a case owes the lab: the price plus remake charges, or only the cancel charge. */
export function payableOf(c: { status: string; cost: unknown; extraCharges: unknown; cancelCharge: unknown }) {
  return c.status === "cancelled" ? paisa(c.cancelCharge as number) : paisa(c.cost as number) + paisa(c.extraCharges as number);
}

/** Recompute a case's payable after a change to its price, charges or status, then rebalance the lab. */
export async function refreshCase(tx: Tx, caseId: number, by: number | null = null) {
  const c = await tx.labCase.findUniqueOrThrow({ where: { id: caseId } });
  await tx.labCase.update({ where: { id: caseId }, data: { payable: taka(payableOf(c)) } });
  await settleVendor(tx, c.vendorId, [], by);
}

/**
 * Bring a lab's books into line, inside its lock:
 * 1. a case that now owes less than was paid on it (price lowered, cancelled) gives the
 *    difference back as credit, latest payments first;
 * 2. credit (payments not fully applied, oldest first) pays the unpaid cases: the cases in
 *    `prefer` first, in that order, then the rest oldest first.
 * Returns the parts created, so callers can note them on the cases.
 */
export async function settleVendor(tx: Tx, vendorId: number, prefer: number[] = [], by: number | null = null) {
  await lockVendor(tx, vendorId);

  const overpaid = await tx.labCase.findMany({
    where: { vendorId, paid: { gt: rawPrisma.labCase.fields.payable } },
    select: { id: true, paid: true, payable: true },
  });
  for (const c of overpaid) {
    let excess = paisa(c.paid) - paisa(c.payable);
    const parts = await tx.labPaymentAllocation.findMany({ where: { caseId: c.id }, orderBy: { id: "desc" } });
    for (const part of parts) {
      if (excess <= 0) break;
      const back = Math.min(excess, paisa(part.amount));
      if (back === paisa(part.amount)) await tx.labPaymentAllocation.delete({ where: { id: part.id } });
      else await tx.labPaymentAllocation.update({ where: { id: part.id }, data: { amount: taka(paisa(part.amount) - back) } });
      await tx.labPayment.update({ where: { id: part.paymentId }, data: { allocated: { decrement: taka(back) } } });
      excess -= back;
      await tx.labCaseEvent.create({
        data: { caseId: c.id, action: "credit returned", amount: taka(back), note: `From payment #${part.paymentId}, now credit with the lab`, createdBy: by },
      });
    }
    await tx.labCase.update({ where: { id: c.id }, data: { paid: c.payable } });
  }

  const credit = await tx.labPayment.findMany({
    where: { vendorId, reversedAt: null, allocated: { lt: rawPrisma.labPayment.fields.amount } },
    orderBy: [{ date: "asc" }, { id: "asc" }],
    select: { id: true, amount: true, allocated: true },
  });
  const created: { paymentId: number; caseId: number; amount: number }[] = [];
  if (credit.length === 0) return created;

  const unpaid = await tx.labCase.findMany({
    where: { vendorId, payable: { gt: rawPrisma.labCase.fields.paid } },
    orderBy: [{ sentDate: "asc" }, { id: "asc" }],
    select: { id: true, payable: true, paid: true },
  });
  const rank = (id: number) => (prefer.includes(id) ? prefer.indexOf(id) : prefer.length);
  unpaid.sort((a, b) => rank(a.id) - rank(b.id));

  let ci = 0;
  for (const c of unpaid) {
    let due = paisa(c.payable) - paisa(c.paid);
    while (due > 0 && ci < credit.length) {
      const p = credit[ci];
      const left = paisa(p.amount) - paisa(p.allocated);
      const part = Math.min(due, left);
      const existing = await tx.labPaymentAllocation.findUnique({ where: { paymentId_caseId: { paymentId: p.id, caseId: c.id } } });
      if (existing) await tx.labPaymentAllocation.update({ where: { id: existing.id }, data: { amount: { increment: taka(part) } } });
      else await tx.labPaymentAllocation.create({ data: { paymentId: p.id, caseId: c.id, amount: taka(part) } });
      p.allocated = taka(paisa(p.allocated) + part);
      await tx.labPayment.update({ where: { id: p.id }, data: { allocated: p.allocated } });
      await tx.labCase.update({ where: { id: c.id }, data: { paid: { increment: taka(part) } } });
      created.push({ paymentId: p.id, caseId: c.id, amount: part / 100 });
      due -= part;
      if (paisa(p.amount) - paisa(p.allocated) <= 0) ci++;
    }
    if (ci >= credit.length) break;
  }
  // Each part shows in its case's history
  const merged = new Map<string, { paymentId: number; caseId: number; amount: number }>();
  for (const p of created) {
    const k = `${p.paymentId}:${p.caseId}`;
    const m = merged.get(k) ?? { ...p, amount: 0 };
    m.amount += p.amount;
    merged.set(k, m);
  }
  if (merged.size > 0) {
    await tx.labCaseEvent.createMany({
      data: Array.from(merged.values(), (m) => ({
        caseId: m.caseId,
        action: "payment",
        amount: taka(Math.round(m.amount * 100)),
        note: `Payment #${m.paymentId}`,
        createdBy: by,
      })),
    });
  }
  return created;
}

export type PaymentInput = {
  vendorId: number;
  chamberId: number | null;
  date: Date;
  amount: number;
  method: string;
  reference?: string | null;
  note?: string | null;
  createdBy: number | null;
  /** Cases to pay first, in this order; anything left goes to the oldest unpaid cases. */
  caseIds?: number[];
};

/** Record money paid to a lab and apply it. Notes the payment on each case it pays. */
export async function recordPayment(tx: Tx, input: PaymentInput) {
  await lockVendor(tx, input.vendorId);
  const payment = await tx.labPayment.create({
    data: {
      vendorId: input.vendorId,
      chamberId: input.chamberId,
      date: input.date,
      amount: taka(Math.round(input.amount * 100)),
      method: input.method,
      reference: input.reference || null,
      note: input.note || null,
      createdBy: input.createdBy,
    },
  });
  await settleVendor(tx, input.vendorId, input.caseIds ?? [], input.createdBy);
  return tx.labPayment.findUniqueOrThrow({ where: { id: payment.id } });
}

/** Undo a payment entered by mistake. The record stays, marked reversed; its cases owe again. */
export async function reversePayment(tx: Tx, paymentId: number, userId: number | null, reason: string) {
  const payment = await tx.labPayment.findUnique({ where: { id: paymentId } });
  if (!payment) return null;
  await lockVendor(tx, payment.vendorId);
  const fresh = await tx.labPayment.findUniqueOrThrow({ where: { id: paymentId } });
  if (fresh.reversedAt) throw new LabAccountError("This payment was already reversed");
  const parts = await tx.labPaymentAllocation.findMany({ where: { paymentId } });
  for (const part of parts) {
    await tx.labCase.update({ where: { id: part.caseId }, data: { paid: { decrement: part.amount } } });
  }
  await tx.labPaymentAllocation.deleteMany({ where: { paymentId } });
  await tx.labPayment.update({
    where: { id: paymentId },
    data: { allocated: 0, reversedAt: new Date(), reversedBy: userId, reverseReason: reason },
  });
  if (parts.length > 0) {
    await tx.labCaseEvent.createMany({
      data: parts.map((p) => ({ caseId: p.caseId, action: "payment reversed", amount: p.amount, note: `Payment #${paymentId}: ${reason}`, createdBy: userId })),
    });
  }
  // Other credit with the lab may now cover these cases again
  await settleVendor(tx, payment.vendorId, [], userId);
  return tx.labPayment.findUniqueOrThrow({ where: { id: paymentId } });
}

export class LabAccountError extends Error {}

/** A lab's totals: owed on its cases, paid, credit not yet used. */
export async function vendorTotals(vendorIds?: number[]) {
  const where = vendorIds ? { vendorId: { in: vendorIds } } : {};
  const [cases, payments] = await Promise.all([
    prisma.labCase.groupBy({ by: ["vendorId"], where, _sum: { payable: true, paid: true }, _count: true }),
    prisma.labPayment.groupBy({ by: ["vendorId"], where: { ...where, reversedAt: null }, _sum: { amount: true, allocated: true } }),
  ]);
  const totals = new Map<number, { billed: number; paid: number; due: number; credit: number; cases: number }>();
  const get = (id: number) => totals.get(id) ?? totals.set(id, { billed: 0, paid: 0, due: 0, credit: 0, cases: 0 }).get(id)!;
  for (const c of cases) {
    const t = get(c.vendorId);
    t.billed = Number(c._sum.payable ?? 0);
    t.due = Number(c._sum.payable ?? 0) - Number(c._sum.paid ?? 0);
    t.cases = c._count;
  }
  for (const p of payments) {
    const t = get(p.vendorId);
    t.paid = Number(p._sum.amount ?? 0);
    t.credit = Number(p._sum.amount ?? 0) - Number(p._sum.allocated ?? 0);
  }
  return totals;
}

export type LabExpenseRow = {
  paymentId: number;
  date: Date;
  vendorId: number;
  vendorName: string;
  chamberId: number | null;
  amount: number;
  method: string;
  reference: string | null;
  note: string | null;
  createdBy: number | null;
  /** True for the part not yet applied to a case (an advance) */
  advance: boolean;
};

/**
 * Money paid to labs in a period, as expense rows. Each payment counts for the chambers of the
 * cases it paid; the part not yet applied to any case counts for the chamber it was paid from.
 * With a chamber, only that chamber's share is returned.
 */
export async function labExpenses(dates: Prisma.DateTimeFilter | undefined, chamberId: number | null): Promise<LabExpenseRow[]> {
  const payments = await prisma.labPayment.findMany({
    where: { reversedAt: null, ...(dates && { date: dates }) },
    include: {
      vendor: { select: { name: true } },
      allocations: { select: { amount: true, labCase: { select: { chamberId: true } } } },
    },
    orderBy: [{ date: "desc" }, { id: "desc" }],
  });
  const rows: LabExpenseRow[] = [];
  for (const p of payments) {
    const byChamber = new Map<number | null, { amount: number; advance: boolean }>();
    for (const a of p.allocations) {
      const g = byChamber.get(a.labCase.chamberId) ?? { amount: 0, advance: false };
      g.amount += paisa(a.amount);
      byChamber.set(a.labCase.chamberId, g);
    }
    const unapplied = paisa(p.amount) - paisa(p.allocated);
    if (unapplied > 0) rows.push(row(p, p.chamberId, unapplied, true));
    for (const [cid, g] of byChamber) if (g.amount > 0) rows.push(row(p, cid, g.amount, false));
  }
  return chamberId ? rows.filter((r) => r.chamberId === chamberId) : rows;

  function row(p: (typeof payments)[number], cid: number | null, amountPaisa: number, advance: boolean): LabExpenseRow {
    return {
      paymentId: p.id,
      date: p.date,
      vendorId: p.vendorId,
      vendorName: p.vendor.name,
      chamberId: cid,
      amount: amountPaisa / 100,
      method: p.method,
      reference: p.reference,
      note: p.note,
      createdBy: p.createdBy,
      advance,
    };
  }
}

/** Paid, partly paid or due, for a case's badge. */
export function paymentState(c: { payable: unknown; paid: unknown }) {
  const payable = paisa(c.payable as number);
  const paid = paisa(c.paid as number);
  if (payable === 0) return { key: "none", label: "No charge", badge: "badge badge-neutral", due: 0 };
  if (paid >= payable) return { key: "paid", label: "Paid", badge: "badge badge-completed", due: 0 };
  if (paid > 0) return { key: "partial", label: "Partly paid", badge: "badge badge-warning", due: (payable - paid) / 100 };
  return { key: "due", label: "Unpaid", badge: "badge badge-danger", due: payable / 100 };
}

/** The clinic's labs for the order form: name, whether in use, and the price list. */
export async function vendorOptions() {
  const vendors = await prisma.labVendor.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true, isActive: true, prices: { select: { work: true, price: true }, orderBy: { work: "asc" } } },
  });
  return vendors.map((v) => ({ ...v, prices: v.prices.map((p) => ({ work: p.work, price: Number(p.price) })) }));
}
