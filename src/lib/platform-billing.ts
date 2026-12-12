import { Prisma } from "@prisma/client";
import { z } from "zod";
import { rawPrisma } from "@/lib/db";
import { endOfDay, startOfDay } from "@/lib/superadmin";

/**
 * The platform billing clinics: invoices, and payments applied to them.
 *
 * Each invoice has a total and a paid (the sum of the payment parts applied to it). A payment is
 * applied to the clinic's unpaid invoices, oldest due first (or the ones chosen first); anything
 * left over is credit that pays the clinic's next invoice when it is issued. Payments are reversed,
 * never deleted; a voided invoice gives what was paid on it back as credit. No VAT.
 * All changes for one clinic run under one lock.
 */

// The unguarded client's transaction (the platform works across clinics)
export type Tx = Parameters<Parameters<typeof rawPrisma.$transaction>[0]>[0];
export const PAY_METHODS = ["Cash", "bKash", "Nagad", "Rocket", "Bank", "Card", "Cheque"] as const;

const paisa = (v: unknown) => Math.round(Number(v ?? 0) * 100);
const taka = (p: number) => new Prisma.Decimal(p).dividedBy(100);
const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2027-12-31");

export class BillingError extends Error {}

export const invoiceSchema = z.object({
  licenseId: z.number().int().positive(),
  description: z.string().trim().min(2, "Describe the charge").max(300),
  amount: z.number().positive("Amount must be more than zero").max(100_000_000),
  discount: z.number().min(0).max(100_000_000).default(0),
  issueDate: dateOnly.optional(),
  dueDate: dateOnly.optional(),
  note: z.string().trim().max(500).nullable().optional(),
});

export const paymentSchema = z.object({
  licenseId: z.number().int().positive(),
  amount: z.number().positive("Amount must be more than zero").max(100_000_000),
  date: dateOnly,
  method: z.enum(PAY_METHODS).default("Cash"),
  reference: z.string().trim().max(100).nullable().optional(),
  note: z.string().trim().max(300).nullable().optional(),
  /** Invoices to pay first, in order; the rest goes to the oldest unpaid */
  invoiceIds: z.array(z.number().int().positive()).max(200).optional(),
});

export const reasonSchema = z.object({ reason: z.string().trim().min(3, "Say why").max(300) });

async function lock(tx: Tx, key: string, id: number) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, ${id}::bigint))`;
}

const todayKey = () => new Date().toLocaleDateString("en-CA");
const addDays = (key: string, n: number) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};

/**
 * Apply a clinic's credit to its unpaid invoices: give back anything paid over an invoice's total
 * (voided or lowered), then pay invoices with unapplied payments, the `prefer` ones first, then the
 * oldest due. Call inside the clinic's lock.
 */
export async function settleClinic(tx: Tx, licenseId: number, prefer: number[] = []) {
  await lock(tx, "platform-billing", licenseId);

  const over = await tx.platformInvoice.findMany({ where: { licenseId, paid: { gt: rawPrisma.platformInvoice.fields.total } } });
  for (const inv of over) {
    let excess = paisa(inv.paid) - paisa(inv.total);
    const parts = await tx.platformPaymentAllocation.findMany({ where: { invoiceId: inv.id }, orderBy: { id: "desc" } });
    for (const part of parts) {
      if (excess <= 0) break;
      const back = Math.min(excess, paisa(part.amount));
      if (back === paisa(part.amount)) await tx.platformPaymentAllocation.delete({ where: { id: part.id } });
      else await tx.platformPaymentAllocation.update({ where: { id: part.id }, data: { amount: taka(paisa(part.amount) - back) } });
      await tx.platformPayment.update({ where: { id: part.paymentId }, data: { allocated: { decrement: taka(back) } } });
      excess -= back;
    }
    await tx.platformInvoice.update({ where: { id: inv.id }, data: { paid: inv.total } });
  }

  const credit = await tx.platformPayment.findMany({
    where: { licenseId, reversedAt: null, allocated: { lt: rawPrisma.platformPayment.fields.amount } },
    orderBy: [{ date: "asc" }, { id: "asc" }],
  });
  if (credit.length === 0) return;
  const unpaid = await tx.platformInvoice.findMany({
    where: { licenseId, voidedAt: null, total: { gt: rawPrisma.platformInvoice.fields.paid } },
    orderBy: [{ dueDate: "asc" }, { id: "asc" }],
  });
  const rank = (id: number) => (prefer.includes(id) ? prefer.indexOf(id) : prefer.length);
  unpaid.sort((a, b) => rank(a.id) - rank(b.id));

  let ci = 0;
  for (const inv of unpaid) {
    let due = paisa(inv.total) - paisa(inv.paid);
    while (due > 0 && ci < credit.length) {
      const p = credit[ci];
      const part = Math.min(due, paisa(p.amount) - paisa(p.allocated));
      const existing = await tx.platformPaymentAllocation.findUnique({ where: { paymentId_invoiceId: { paymentId: p.id, invoiceId: inv.id } } });
      if (existing) await tx.platformPaymentAllocation.update({ where: { id: existing.id }, data: { amount: { increment: taka(part) } } });
      else await tx.platformPaymentAllocation.create({ data: { paymentId: p.id, invoiceId: inv.id, amount: taka(part) } });
      p.allocated = taka(paisa(p.allocated) + part);
      await tx.platformPayment.update({ where: { id: p.id }, data: { allocated: p.allocated } });
      await tx.platformInvoice.update({ where: { id: inv.id }, data: { paid: { increment: taka(part) } } });
      due -= part;
      if (paisa(p.amount) - paisa(p.allocated) <= 0) ci++;
    }
    if (ci >= credit.length) break;
  }
}

async function nextNo(tx: Tx, kind: "invoice" | "receipt") {
  await lock(tx, `platform-${kind}-no`, 0);
  const last =
    kind === "invoice"
      ? (await tx.platformInvoice.aggregate({ _max: { invoiceNo: true } }))._max.invoiceNo
      : (await tx.platformPayment.aggregate({ _max: { receiptNo: true } }))._max.receiptNo;
  return (last ?? 0) + 1;
}

/** Issue an invoice to a clinic. Credit the clinic already has pays it straight away. */
export async function createInvoice(
  input: z.infer<typeof invoiceSchema> & { subscriptionId?: number | null },
  by: number | null,
  tx?: Tx
) {
  const run = async (t: Tx) => {
    const settings = await t.platformSettings.findUnique({ where: { id: 1 } });
    const issue = input.issueDate ?? todayKey();
    const due = input.dueDate ?? addDays(issue, settings?.invoiceDueDays ?? 7);
    if (due < issue) throw new BillingError("The due date is before the invoice date");
    if (input.discount > input.amount) throw new BillingError("The discount is more than the amount");
    const total = paisa(input.amount) - paisa(input.discount);
    const invoice = await t.platformInvoice.create({
      data: {
        invoiceNo: await nextNo(t, "invoice"),
        licenseId: input.licenseId,
        subscriptionId: input.subscriptionId ?? null,
        issueDate: startOfDay(issue),
        dueDate: endOfDay(due),
        description: input.description,
        amount: taka(paisa(input.amount)),
        discount: taka(paisa(input.discount)),
        total: taka(total),
        note: input.note || null,
        createdBy: by,
      },
    });
    await settleClinic(t, input.licenseId);
    return t.platformInvoice.findUniqueOrThrow({ where: { id: invoice.id } });
  };
  return tx ? run(tx) : rawPrisma.$transaction(run);
}

/** Record money a clinic paid, and apply it. */
export async function recordPayment(input: z.infer<typeof paymentSchema>, by: number | null) {
  return rawPrisma.$transaction(async (tx) => {
    await lock(tx, "platform-billing", input.licenseId);
    const payment = await tx.platformPayment.create({
      data: {
        receiptNo: await nextNo(tx, "receipt"),
        licenseId: input.licenseId,
        date: startOfDay(input.date),
        amount: taka(paisa(input.amount)),
        method: input.method,
        reference: input.reference || null,
        note: input.note || null,
        createdBy: by,
      },
    });
    const mine = input.invoiceIds?.length
      ? (await tx.platformInvoice.findMany({ where: { id: { in: input.invoiceIds }, licenseId: input.licenseId }, select: { id: true } })).map((i) => i.id)
      : [];
    await settleClinic(tx, input.licenseId, (input.invoiceIds ?? []).filter((id) => mine.includes(id)));
    return tx.platformPayment.findUniqueOrThrow({ where: { id: payment.id } });
  });
}

/** Undo a payment entered by mistake: kept, marked reversed; its invoices owe again. */
export async function reversePayment(id: number, by: number | null, reason: string) {
  return rawPrisma.$transaction(async (tx) => {
    const found = await tx.platformPayment.findUnique({ where: { id } });
    if (!found) return null;
    await lock(tx, "platform-billing", found.licenseId);
    const p = await tx.platformPayment.findUniqueOrThrow({ where: { id } });
    if (p.reversedAt) throw new BillingError("This payment was already reversed");
    const parts = await tx.platformPaymentAllocation.findMany({ where: { paymentId: id } });
    for (const part of parts) await tx.platformInvoice.update({ where: { id: part.invoiceId }, data: { paid: { decrement: part.amount } } });
    await tx.platformPaymentAllocation.deleteMany({ where: { paymentId: id } });
    await tx.platformPayment.update({ where: { id }, data: { allocated: 0, reversedAt: new Date(), reversedBy: by, reverseReason: reason } });
    await settleClinic(tx, p.licenseId);
    return tx.platformPayment.findUniqueOrThrow({ where: { id } });
  });
}

/** Cancel an invoice issued by mistake: it owes nothing, and what was paid on it becomes credit. */
export async function voidInvoice(id: number, reason: string) {
  return rawPrisma.$transaction(async (tx) => {
    const found = await tx.platformInvoice.findUnique({ where: { id } });
    if (!found) return null;
    await lock(tx, "platform-billing", found.licenseId);
    const inv = await tx.platformInvoice.findUniqueOrThrow({ where: { id } });
    if (inv.voidedAt) throw new BillingError("This invoice was already voided");
    await tx.platformInvoice.update({ where: { id }, data: { voidedAt: new Date(), voidReason: reason, total: 0 } });
    await settleClinic(tx, inv.licenseId);
    return tx.platformInvoice.findUniqueOrThrow({ where: { id } });
  });
}

/** Per clinic: invoiced, paid, owed, overdue and credit. */
export async function clinicBalances(licenseIds?: number[]) {
  const where = licenseIds ? { licenseId: { in: licenseIds } } : {};
  const now = new Date();
  const [inv, overdue, pay] = await Promise.all([
    rawPrisma.platformInvoice.groupBy({ by: ["licenseId"], where: { ...where, voidedAt: null }, _sum: { total: true, paid: true } }),
    rawPrisma.platformInvoice.findMany({
      where: { ...where, voidedAt: null, dueDate: { lt: now }, total: { gt: rawPrisma.platformInvoice.fields.paid } },
      select: { licenseId: true, total: true, paid: true },
    }),
    rawPrisma.platformPayment.groupBy({ by: ["licenseId"], where: { ...where, reversedAt: null }, _sum: { amount: true, allocated: true } }),
  ]);
  const out = new Map<number, { invoiced: number; paid: number; due: number; overdue: number; credit: number }>();
  const get = (id: number) => out.get(id) ?? out.set(id, { invoiced: 0, paid: 0, due: 0, overdue: 0, credit: 0 }).get(id)!;
  for (const g of inv) {
    const b = get(g.licenseId);
    b.invoiced = Number(g._sum.total ?? 0);
    b.due = (paisa(g._sum.total) - paisa(g._sum.paid)) / 100;
  }
  for (const o of overdue) get(o.licenseId).overdue += (paisa(o.total) - paisa(o.paid)) / 100;
  for (const g of pay) {
    const b = get(g.licenseId);
    b.paid = Number(g._sum.amount ?? 0);
    b.credit = (paisa(g._sum.amount) - paisa(g._sum.allocated)) / 100;
  }
  return out;
}

export const invoiceLabel = (n: number) => `INV-${String(n).padStart(4, "0")}`;
export const receiptLabel = (n: number) => `RCV-${String(n).padStart(4, "0")}`;
