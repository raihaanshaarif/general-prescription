import { NextRequest, NextResponse } from "next/server";
import { rawPrisma } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/superadmin";
import { clinicBalances } from "@/lib/platform-billing";

const DAY = 86400_000;

/**
 * GET ?clinic=&from=&to=: billing overview. Totals, how long money has been owed, each clinic's
 * balance, and the invoices and payments (in the dates, for one clinic or all).
 */
export async function GET(req: NextRequest) {
  const caller = await requireSuperAdmin("billing");
  if (caller instanceof NextResponse) return caller;
  const sp = req.nextUrl.searchParams;
  const licenseId = Number(sp.get("clinic")) || undefined;
  const from = sp.get("from") ? new Date(`${sp.get("from")}T00:00:00`) : undefined;
  const to = sp.get("to") ? new Date(`${sp.get("to")}T23:59:59`) : undefined;
  const range = from || to ? { ...(from && { gte: from }), ...(to && { lte: to }) } : undefined;

  const [invoices, payments, clinics, balances, people] = await Promise.all([
    rawPrisma.platformInvoice.findMany({
      where: { licenseId, ...(range && { issueDate: range }) },
      orderBy: [{ issueDate: "desc" }, { id: "desc" }],
      take: 1000,
    }),
    rawPrisma.platformPayment.findMany({
      where: { licenseId, ...(range && { date: range }) },
      orderBy: [{ date: "desc" }, { id: "desc" }],
      include: { allocations: { select: { amount: true, invoice: { select: { id: true, invoiceNo: true } } } } },
      take: 1000,
    }),
    rawPrisma.license.findMany({ select: { id: true, clinicName: true }, orderBy: { clinicName: "asc" } }),
    clinicBalances(licenseId ? [licenseId] : undefined),
    rawPrisma.user.findMany({ where: { userType: "superadmin" }, select: { id: true, firstName: true, lastName: true } }),
  ]);
  const name = new Map(clinics.map((c) => [c.id, c.clinicName]));
  const who = new Map(people.map((p) => [p.id, `${p.firstName} ${p.lastName}`.trim()]));

  // Unpaid amounts by how far past their due date they are (all dates, not just the range)
  const open = await rawPrisma.platformInvoice.findMany({
    where: { licenseId, voidedAt: null, total: { gt: rawPrisma.platformInvoice.fields.paid } },
    select: { dueDate: true, total: true, paid: true },
  });
  const aging = { notDue: 0, d1_30: 0, d31_60: 0, d61_90: 0, d90: 0 };
  for (const i of open) {
    const owed = Number(i.total) - Number(i.paid);
    const late = Math.floor((Date.now() - i.dueDate.getTime()) / DAY);
    if (late < 1) aging.notDue += owed;
    else if (late <= 30) aging.d1_30 += owed;
    else if (late <= 60) aging.d31_60 += owed;
    else if (late <= 90) aging.d61_90 += owed;
    else aging.d90 += owed;
  }

  const live = invoices.filter((i) => !i.voidedAt);
  const livePay = payments.filter((p) => !p.reversedAt);
  return NextResponse.json({
    summary: {
      invoiced: live.reduce((s, i) => s + Number(i.total), 0),
      collected: livePay.reduce((s, p) => s + Number(p.amount), 0),
      outstanding: Array.from(balances.values()).reduce((s, b) => s + b.due, 0),
      overdue: Array.from(balances.values()).reduce((s, b) => s + b.overdue, 0),
      credit: Array.from(balances.values()).reduce((s, b) => s + b.credit, 0),
    },
    aging,
    clinics: clinics.map((c) => ({ ...c, ...(balances.get(c.id) ?? { invoiced: 0, paid: 0, due: 0, overdue: 0, credit: 0 }) })),
    invoices: invoices.map((i) => ({
      ...i,
      amount: Number(i.amount),
      discount: Number(i.discount),
      total: Number(i.total),
      paid: Number(i.paid),
      clinicName: name.get(i.licenseId) ?? "",
    })),
    payments: payments.map((p) => ({
      ...p,
      amount: Number(p.amount),
      allocated: Number(p.allocated),
      clinicName: name.get(p.licenseId) ?? "",
      by: p.createdBy ? who.get(p.createdBy) ?? "" : "",
      allocations: p.allocations.map((a) => ({ amount: Number(a.amount), invoiceId: a.invoice.id, invoiceNo: a.invoice.invoiceNo })),
    })),
  });
}
