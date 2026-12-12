/**
 * Billing clinics: invoices, payments applied oldest first, credit, voids and reversals, through
 * the real routes and database. Run against a throwaway database only:
 * TEST_DATABASE_URL=postgresql://.../dental_test npm test
 */
import { describe, it, expect, beforeAll, afterAll, jest } from "@jest/globals";
import { NextRequest } from "next/server";

const dbUrl = process.env.TEST_DATABASE_URL;
const run = dbUrl && /scratch|test/.test(dbUrl) ? describe : describe.skip;

let signedIn: Record<string, unknown> | null = null;
jest.mock("../lib/auth", () => ({ auth: async () => (signedIn ? { user: signedIn } : null) }));
jest.mock("next/navigation", () => ({ redirect: (to: string) => { throw new Error(`redirect ${to}`); }, notFound: () => { throw new Error("notFound"); }, useRouter: () => ({}) }));
jest.mock("lucide-react", () => new Proxy({ __esModule: true }, { get: (t: Record<string, unknown>, k: string) => (k in t ? t[k] : () => null) }));

run("platform billing (database)", () => {
  let db: typeof import("../lib/db");
  let billing: typeof import("../lib/platform-billing");
  let overview: typeof import("../app/api/superadmin/billing/route");
  let invoices: typeof import("../app/api/superadmin/billing/invoices/route");
  let oneInvoice: typeof import("../app/api/superadmin/billing/invoices/[id]/route");
  let payments: typeof import("../app/api/superadmin/billing/payments/route");
  let onePayment: typeof import("../app/api/superadmin/billing/payments/[id]/route");
  let subscribe: typeof import("../app/api/superadmin/licenses/[id]/subscription/route");
  const stamp = Date.now();
  const superAdmin = { id: 0, userType: "superadmin", licenseId: null };
  const req = (body?: unknown, method = body === undefined ? "GET" : "POST", url = "http://localhost/api") =>
    new NextRequest(url, { method, body: body === undefined ? undefined : JSON.stringify(body), headers: { "Content-Type": "application/json" } });
  const params = (id: number) => ({ params: Promise.resolve({ id: String(id) }) });
  const json = async (res: Response) => ({ status: res.status, body: await res.json() });
  const day = (offset: number) => new Date(Date.now() + offset * 86400_000).toLocaleDateString("en-CA");
  let clinic: any;
  let other: any;
  let pkg: any;
  const bill = (amount: number, issueDate: string, extra: Record<string, unknown> = {}) =>
    invoices.POST(req({ licenseId: clinic.id, description: `Charge ${amount}`, amount, issueDate, dueDate: issueDate, ...extra })).then(json);
  const pay = (amount: number, extra: Record<string, unknown> = {}) => payments.POST(req({ licenseId: clinic.id, amount, date: day(0), method: "bKash", ...extra })).then(json);
  const inv = (id: number) => db.rawPrisma.platformInvoice.findUniqueOrThrow({ where: { id } });
  const balance = async () => (await billing.clinicBalances([clinic.id])).get(clinic.id)!;
  const booksBalance = async () => {
    for (const i of await db.rawPrisma.platformInvoice.findMany({ where: { licenseId: clinic.id }, include: { allocations: true } })) {
      expect([i.invoiceNo, Number(i.paid)]).toEqual([i.invoiceNo, Math.round(i.allocations.reduce((s, a) => s + Number(a.amount), 0) * 100) / 100]);
      expect(Number(i.paid)).toBeLessThanOrEqual(Number(i.total));
    }
    for (const p of await db.rawPrisma.platformPayment.findMany({ where: { licenseId: clinic.id }, include: { allocations: true } })) {
      expect([p.receiptNo, Number(p.allocated)]).toEqual([p.receiptNo, Math.round(p.allocations.reduce((s, a) => s + Number(a.amount), 0) * 100) / 100]);
      expect(Number(p.allocated)).toBeLessThanOrEqual(Number(p.amount));
    }
  };

  beforeAll(async () => {
    db = await import("../lib/db");
    billing = await import("../lib/platform-billing");
    overview = await import("../app/api/superadmin/billing/route");
    invoices = await import("../app/api/superadmin/billing/invoices/route");
    oneInvoice = await import("../app/api/superadmin/billing/invoices/[id]/route");
    payments = await import("../app/api/superadmin/billing/payments/route");
    onePayment = await import("../app/api/superadmin/billing/payments/[id]/route");
    subscribe = await import("../app/api/superadmin/licenses/[id]/subscription/route");
    clinic = await db.rawPrisma.license.create({ data: { clinicName: `Billing clinic ${stamp}` } });
    other = await db.rawPrisma.license.create({ data: { clinicName: `Other clinic ${stamp}` } });
    pkg = await db.rawPrisma.package.create({ data: { name: `Yearly ${stamp}`, price: 12000, durationUnit: "months", durationValue: 12 } });
    signedIn = superAdmin;
  });
  afterAll(async () => {
    await db.rawPrisma.$disconnect();
  });

  it("only the super admin bills clinics", async () => {
    signedIn = { id: 1, userType: "admin", licenseId: clinic.id };
    expect((await overview.GET(req())).status).toBe(403);
    expect((await payments.POST(req({ licenseId: clinic.id, amount: 1, date: day(0) }))).status).toBe(403);
    signedIn = superAdmin;
  });

  it("applying a package with a price issues its invoice; it can be skipped", async () => {
    const r = await json(await subscribe.POST(req({ packageId: pkg.id, start: "now", price: 10000 }), params(clinic.id)));
    expect(r.status).toBe(201);
    expect(r.body.invoice).toMatchObject({ total: 10000, paid: 0 });
    const i = await inv(r.body.invoice.id);
    expect(i.subscriptionId).toBe(r.body.id);
    expect(i.description).toMatch(new RegExp(`^Yearly ${stamp}: `));
    // Due in the default 7 days
    expect(Math.round((i.dueDate.getTime() - i.issueDate.getTime()) / 86400_000)).toBe(8);
    const skipped = await json(await subscribe.POST(req({ packageId: pkg.id, start: "renew", invoice: false }), params(other.id)));
    expect(skipped.body.invoice).toBeNull();
    // Clear it, to start the money tests from nothing
    await json(await oneInvoice.PATCH(req({ reason: "Test start" }, "PATCH"), params(r.body.invoice.id)));
  });

  it("a payment pays the oldest due invoices first; the newest stay owed", async () => {
    const a = await bill(1000, day(-40));
    const b = await bill(2000, day(-20));
    const c = await bill(3000, day(-5));
    expect(a.status).toBe(201);
    expect(c.body.invoiceNo).toBe(b.body.invoiceNo + 1);
    const p = await pay(2500);
    expect(p.status).toBe(201);
    expect([Number((await inv(a.body.id)).paid), Number((await inv(b.body.id)).paid), Number((await inv(c.body.id)).paid)]).toEqual([1000, 1500, 0]);
    expect(await balance()).toMatchObject({ invoiced: 6000, paid: 2500, due: 3500, overdue: 3500, credit: 0 });
    // Choosing an invoice pays it first
    await pay(1000, { invoiceIds: [c.body.id] });
    expect([Number((await inv(b.body.id)).paid), Number((await inv(c.body.id)).paid)]).toEqual([1500, 1000]);
    await booksBalance();
  });

  it("paying more than is owed leaves credit, which pays the next invoice when issued", async () => {
    // 2500 owed; pay 3000
    await pay(3000, { method: "Bank", reference: "TRX123" });
    expect(await balance()).toMatchObject({ due: 0, credit: 500 });
    const next = await bill(800, day(0));
    expect(next.body.paid).toBe(500);
    expect(await balance()).toMatchObject({ due: 300, credit: 0 });
    await booksBalance();
  });

  it("voiding a paid invoice turns what was paid into credit, which pays what is still owed", async () => {
    const [first] = await db.rawPrisma.platformInvoice.findMany({ where: { licenseId: clinic.id, voidedAt: null }, orderBy: { id: "asc" }, take: 1 });
    expect(Number(first.paid)).toBe(1000);
    const v = await json(await oneInvoice.PATCH(req({ reason: "Billed twice" }, "PATCH"), params(first.id)));
    expect(v.status).toBe(200);
    expect(v.body).toMatchObject({ total: 0, paid: 0 });
    // 1000 freed: 300 owed is paid, 700 credit left
    expect(await balance()).toMatchObject({ due: 0, credit: 700 });
    expect((await oneInvoice.PATCH(req({ reason: "Again" }, "PATCH"), params(first.id))).status).toBe(409);
    await booksBalance();
  });

  it("reversing a payment makes its invoices owe again, once only", async () => {
    const p = await pay(100);
    const r = await json(await onePayment.PATCH(req({ reason: "Entered twice" }, "PATCH"), params(p.body.id)));
    expect(r.status).toBe(200);
    expect(r.body.reversedAt).toBeTruthy();
    expect((await onePayment.PATCH(req({ reason: "Again" }, "PATCH"), params(p.body.id))).status).toBe(409);
    expect(await balance()).toMatchObject({ credit: 700 });
    // Reversing a payment that paid invoices
    const big = await db.rawPrisma.platformPayment.findFirstOrThrow({ where: { licenseId: clinic.id, amount: 2500 } });
    await onePayment.PATCH(req({ reason: "Bounced" }, "PATCH"), params(big.id));
    const b = await balance();
    expect(b.due).toBeGreaterThan(0);
    await booksBalance();
  });

  it("two payments at once never apply the same money twice", async () => {
    await bill(5000, day(0));
    await Promise.all([pay(1000), pay(1000), pay(1000)]);
    await booksBalance();
  });

  it("the overview: totals, lateness, each clinic's balance, invoices and payments", async () => {
    const o = await json(await overview.GET(req(undefined, "GET", `http://localhost/api?clinic=${clinic.id}`)));
    expect(o.status).toBe(200);
    const b = await balance();
    expect(o.body.summary.outstanding).toBeCloseTo(b.due);
    expect(o.body.clinics.find((c: any) => c.id === clinic.id)).toMatchObject({ due: b.due, credit: b.credit });
    const aging = o.body.aging;
    expect(aging.notDue + aging.d1_30 + aging.d31_60 + aging.d61_90 + aging.d90).toBeCloseTo(b.due);
    expect(o.body.invoices.every((i: any) => i.licenseId === clinic.id)).toBe(true);
  });

  it("printable invoice and receipt load", async () => {
    const i = await db.rawPrisma.platformInvoice.findFirstOrThrow({ where: { licenseId: clinic.id }, orderBy: { id: "desc" } });
    const p = await db.rawPrisma.platformPayment.findFirstOrThrow({ where: { licenseId: clinic.id }, orderBy: { id: "desc" } });
    const invoicePage = (await import("../app/(dashboard)/superadmin/billing/invoices/[id]/page")).default;
    const receiptPage = (await import("../app/(dashboard)/superadmin/billing/receipts/[id]/page")).default;
    expect(await invoicePage({ params: Promise.resolve({ id: String(i.id) }) })).toBeTruthy();
    expect(await receiptPage({ params: Promise.resolve({ id: String(p.id) }) })).toBeTruthy();
    signedIn = { id: 1, userType: "admin", licenseId: clinic.id };
    await expect(invoicePage({ params: Promise.resolve({ id: String(i.id) }) })).rejects.toThrow(/redirect/);
    signedIn = superAdmin;
  });
});
