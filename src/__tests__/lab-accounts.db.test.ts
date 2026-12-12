/**
 * Labs, lab payments and dues, through the real routes and database client.
 * Run against a throwaway database only: TEST_DATABASE_URL=postgresql://.../dental_test npm test
 */
import { describe, it, expect, beforeAll, afterAll, jest } from "@jest/globals";
import { NextRequest } from "next/server";

const dbUrl = process.env.TEST_DATABASE_URL;
const run = dbUrl && /scratch|test/.test(dbUrl) ? describe : describe.skip;

let signedIn: Record<string, unknown> | null = null;
jest.mock("../lib/auth", () => ({ auth: async () => (signedIn ? { user: signedIn } : null) }));

run("lab accounts (database)", () => {
  let db: typeof import("../lib/db");
  let cases: typeof import("../app/api/lab-cases/route");
  let oneCase: typeof import("../app/api/lab-cases/[id]/route");
  let vendors: typeof import("../app/api/lab-vendors/route");
  let oneVendor: typeof import("../app/api/lab-vendors/[id]/route");
  let prices: typeof import("../app/api/lab-vendors/[id]/prices/route");
  let payments: typeof import("../app/api/lab-payments/route");
  let onePayment: typeof import("../app/api/lab-payments/[id]/route");
  let accounts: typeof import("../lib/lab-accounts");
  const stamp = Date.now();
  const A: Record<string, any> = {};
  const B: Record<string, any> = {};

  const req = (body?: unknown, method = body === undefined ? "GET" : "POST") =>
    new NextRequest("http://localhost/api", { method, body: body === undefined ? undefined : JSON.stringify(body), headers: { "Content-Type": "application/json" } });
  const params = (id: number) => ({ params: Promise.resolve({ id: String(id) }) });
  const as = (c: Record<string, any>, who: "admin" | "doctor" | "staff" = "admin") => {
    const u = c[who];
    signedIn = { id: u.id, userType: u.userType, licenseId: c.license.id, activeChamberId: c.chamber1.id, practicesAsDoctor: u.practicesAsDoctor };
  };
  const inClinic = <T,>(c: Record<string, any>, fn: () => Promise<T>) => db.withLicense(c.license.id, fn);
  const json = async (res: Response) => ({ status: res.status, body: await res.json() });
  const today = "2026-12-03";
  const day = (n: number) => `2026-11-${String(n).padStart(2, "0")}`;

  const send = (c: Record<string, any>, vendorId: number, cost: number, extra: Record<string, unknown> = {}) =>
    inClinic(c, async () =>
      json(
        await cases.POST(
          req({ patientId: c.patient.id, doctorId: c.admin.id, vendorId, work: "Zirconia crown", teeth: "16", cost, sentDate: today, ...extra })
        )
      )
    );
  const pay = (c: Record<string, any>, vendorId: number, amount: number, extra: Record<string, unknown> = {}) =>
    inClinic(c, async () => json(await payments.POST(req({ vendorId, amount, date: today, ...extra }))));
  const act = (c: Record<string, any>, id: number, body: Record<string, unknown>) =>
    inClinic(c, async () => json(await oneCase.PATCH(req(body, "PATCH"), params(id))));
  const getCase = (id: number) => db.rawPrisma.labCase.findUniqueOrThrow({ where: { id } });

  /** Every case's paid equals its parts and never exceeds what it owes; every payment's parts add up. */
  const booksBalance = async (licenseId: number) => {
    const cs = await db.rawPrisma.labCase.findMany({ where: { licenseId }, include: { allocations: true } });
    for (const c of cs) {
      const parts = c.allocations.reduce((s, a) => s + Number(a.amount), 0);
      expect([c.caseNo, Number(c.paid)]).toEqual([c.caseNo, Math.round(parts * 100) / 100]);
      expect(Number(c.paid)).toBeLessThanOrEqual(Number(c.payable));
    }
    const ps = await db.rawPrisma.labPayment.findMany({ where: { licenseId }, include: { allocations: true } });
    for (const p of ps) {
      const parts = p.allocations.reduce((s, a) => s + Number(a.amount), 0);
      expect([p.id, Number(p.allocated)]).toEqual([p.id, Math.round(parts * 100) / 100]);
      expect(Number(p.allocated)).toBeLessThanOrEqual(Number(p.amount));
      if (p.reversedAt) expect(p.allocations).toHaveLength(0);
    }
  };

  beforeAll(async () => {
    db = await import("../lib/db");
    cases = await import("../app/api/lab-cases/route");
    oneCase = await import("../app/api/lab-cases/[id]/route");
    vendors = await import("../app/api/lab-vendors/route");
    oneVendor = await import("../app/api/lab-vendors/[id]/route");
    prices = await import("../app/api/lab-vendors/[id]/prices/route");
    payments = await import("../app/api/lab-payments/route");
    onePayment = await import("../app/api/lab-payments/[id]/route");
    accounts = await import("../lib/lab-accounts");
    for (const [name, c] of [["A", A], ["B", B]] as const) {
      c.license = await db.rawPrisma.license.create({ data: { clinicName: `Lab clinic ${name} ${stamp}` } });
      const mk = (u: string, userType: "admin" | "doctor" | "staff", practicesAsDoctor = false) =>
        db.rawPrisma.user.create({ data: { licenseId: c.license.id, username: `${u}${name}${stamp}`, password: "x", firstName: u, lastName: name, userType, practicesAsDoctor } });
      c.admin = await mk("owner", "admin", true);
      c.doctor = await mk("doc", "doctor");
      c.staff = await mk("desk", "staff");
      await inClinic(c, async () => {
        c.chamber1 = await db.prisma.chamber.create({ data: { name: `Dhanmondi ${name}`, isDefault: true } });
        c.chamber2 = await db.prisma.chamber.create({ data: { name: `Uttara ${name}` } });
        await db.prisma.staffChamber.create({ data: { staffId: c.staff.id, chamberId: c.chamber1.id } });
        await db.prisma.doctorChamber.create({ data: { doctorId: c.doctor.id, chamberId: c.chamber1.id } });
        c.patient = await db.prisma.patient.create({ data: { patientNo: 1, name: `Lab patient ${name}`, createdBy: c.staff.id } });
      });
    }
  });
  afterAll(async () => {
    await db.rawPrisma.$disconnect();
  });

  it("labs: doctors and admins add them, names are unique per clinic, staff cannot", async () => {
    as(A, "doctor");
    const made = await inClinic(A, async () => json(await vendors.POST(req({ name: "Dhaka Dental Lab", phone: "01700" }))));
    expect(made.status).toBe(201);
    A.lab = made.body;
    expect((await inClinic(A, async () => vendors.POST(req({ name: "dhaka dental lab" })))).status).toBe(409);
    as(A, "staff");
    expect((await inClinic(A, async () => vendors.POST(req({ name: "Another lab" })))).status).toBe(403);
    // The same name is fine in another clinic
    as(B);
    const b = await inClinic(B, async () => json(await vendors.POST(req({ name: "Dhaka Dental Lab" }))));
    expect(b.status).toBe(201);
    B.lab = b.body;
    // Only an admin sets prices
    as(A, "doctor");
    expect((await inClinic(A, async () => prices.PUT(req({ prices: [{ work: "Zirconia crown", price: 500 }] }, "PUT"), params(A.lab.id)))).status).toBe(403);
    as(A);
    expect((await inClinic(A, async () => prices.PUT(req({ prices: [{ work: "Zirconia crown", price: 500 }] }, "PUT"), params(A.lab.id)))).status).toBe(200);
  });

  it("sending work: numbered per clinic, paying part now leaves the rest due", async () => {
    as(A);
    const sent = await send(A, A.lab.id, 500, { payNow: { amount: 200, method: "MobileBanking" } });
    expect(sent.status).toBe(201);
    expect(sent.body).toMatchObject({ caseNo: 1, status: "sent" });
    const c = await getCase(sent.body.id);
    expect([Number(c.payable), Number(c.paid)]).toEqual([500, 200]);
    const events = await db.rawPrisma.labCaseEvent.findMany({ where: { caseId: c.id }, orderBy: { id: "asc" } });
    expect(events.map((e) => [e.action, e.amount === null ? null : Number(e.amount)])).toEqual([["sent", null], ["payment", 200]]);
    A.first = c;
  });

  it("receiving: anyone at the desk, the rest can be paid then (by a doctor or admin)", async () => {
    as(A, "staff");
    expect((await act(A, A.first.id, { action: "received", payment: { amount: 300 } })).status).toBe(403);
    expect((await act(A, A.first.id, { action: "received" })).status).toBe(200);
    as(A);
    // Pay the rest later, on the case
    expect((await pay(A, A.lab.id, 300, { caseIds: [A.first.id] })).status).toBe(201);
    expect(Number((await getCase(A.first.id)).paid)).toBe(500);
    await booksBalance(A.license.id);
  });

  it("a bulk payment pays the oldest work first and leaves the newest due", async () => {
    as(A);
    const made = await inClinic(A, async () => json(await vendors.POST(req({ name: "Precision Lab" }))));
    A.bulkLab = made.body;
    const ids: number[] = [];
    for (let i = 1; i <= 10; i++) ids.push((await send(A, A.bulkLab.id, 500, { sentDate: day(i) })).body.id);
    const p = await pay(A, A.bulkLab.id, 3000);
    expect(p.status).toBe(201);
    const after = await Promise.all(ids.map(getCase));
    expect(after.map((c) => Number(c.paid))).toEqual([500, 500, 500, 500, 500, 500, 0, 0, 0, 0]);
    const totals = (await inClinic(A, () => accounts.vendorTotals([A.bulkLab.id]))).get(A.bulkLab.id)!;
    expect(totals).toMatchObject({ billed: 5000, paid: 3000, due: 2000, credit: 0, cases: 10 });
    // A partial payment pays part of the next case
    await pay(A, A.bulkLab.id, 700);
    expect((await Promise.all(ids.map(getCase))).map((c) => Number(c.paid))).toEqual([500, 500, 500, 500, 500, 500, 500, 200, 0, 0]);
    // Choosing a case pays that one first
    await pay(A, A.bulkLab.id, 500, { caseIds: [ids[9]] });
    expect((await Promise.all(ids.map(getCase))).map((c) => Number(c.paid))).toEqual([500, 500, 500, 500, 500, 500, 500, 200, 0, 500]);
    A.bulkIds = ids;
    await booksBalance(A.license.id);
  });

  it("paying more than is owed leaves credit, used by the next work sent", async () => {
    as(A);
    // 800 still owed (300 + 500); pay 1000
    await pay(A, A.bulkLab.id, 1000);
    let t = (await inClinic(A, () => accounts.vendorTotals([A.bulkLab.id]))).get(A.bulkLab.id)!;
    expect([t.due, t.credit]).toEqual([0, 200]);
    const next = await send(A, A.bulkLab.id, 500);
    expect(Number((await getCase(next.body.id)).paid)).toBe(200);
    t = (await inClinic(A, () => accounts.vendorTotals([A.bulkLab.id]))).get(A.bulkLab.id)!;
    expect([t.due, t.credit]).toEqual([300, 0]);
    A.next = next.body;
    await booksBalance(A.license.id);
  });

  it("cancelling keeps only the lab's charge; the rest of what was paid becomes credit", async () => {
    as(A);
    // Case 1 of the bulk lab was paid 500 in full; cancel with a 100 charge
    const r = await act(A, A.bulkIds[0], { action: "cancel", charge: 100, reason: "Patient changed mind" });
    expect(r.status).toBe(200);
    const c = await getCase(A.bulkIds[0]);
    expect([c.status, Number(c.payable), Number(c.paid)]).toEqual(["cancelled", 100, 100]);
    // The 400 freed goes straight to the 300 still owed on the newest case, 100 stays as credit
    expect(Number((await getCase(A.next.id)).paid)).toBe(500);
    const t = (await inClinic(A, () => accounts.vendorTotals([A.bulkLab.id]))).get(A.bulkLab.id)!;
    expect([t.due, t.credit]).toEqual([0, 100]);
    // Reopening owes the full price again, and credit pays what it can
    await act(A, A.bulkIds[0], { action: "reopen" });
    const back = await getCase(A.bulkIds[0]);
    expect([back.status, Number(back.payable), Number(back.paid)]).toEqual(["sent", 500, 200]);
    await booksBalance(A.license.id);
  });

  it("a charged remake adds to the bill; a free one does not", async () => {
    as(A);
    await act(A, A.bulkIds[1], { action: "received" });
    expect((await act(A, A.bulkIds[1], { action: "remake", reason: "Shade too light", charge: 0 })).status).toBe(200);
    expect(Number((await getCase(A.bulkIds[1])).payable)).toBe(500);
    await act(A, A.bulkIds[1], { action: "received" });
    await act(A, A.bulkIds[1], { action: "remake", reason: "Doctor asked for a change", charge: 150 });
    const c = await getCase(A.bulkIds[1]);
    expect([Number(c.payable), Number(c.paid), c.remakeCount]).toEqual([650, 500, 2]);
  });

  it("trial: back from the lab for a try-in, then sent back", async () => {
    as(A, "staff");
    expect((await act(A, A.bulkIds[2], { action: "trial", note: "Wax try-in" })).status).toBe(200);
    expect((await getCase(A.bulkIds[2])).status).toBe("trial");
    expect((await act(A, A.bulkIds[2], { action: "resend" })).status).toBe(403);
    as(A, "doctor");
    expect((await act(A, A.bulkIds[2], { action: "resend", note: "Teeth set, finish it", dueDate: today })).status).toBe(200);
    expect((await getCase(A.bulkIds[2])).status).toBe("sent");
  });

  it("a lowered price gives back what was paid over it", async () => {
    as(A);
    const c = await getCase(A.bulkIds[3]);
    const res = await inClinic(A, async () =>
      oneCase.PUT(
        req({ patientId: c.patientId, doctorId: c.doctorId, vendorId: c.vendorId, work: c.work, teeth: c.teeth, cost: 400, sentDate: day(4) }, "PUT"),
        params(c.id)
      )
    );
    expect(res.status).toBe(200);
    expect([Number((await getCase(c.id)).payable), Number((await getCase(c.id)).paid)]).toEqual([400, 400]);
    // Moving a paid case to another lab is refused
    const moved = await inClinic(A, async () =>
      oneCase.PUT(req({ patientId: c.patientId, doctorId: c.doctorId, vendorId: A.lab.id, work: c.work, cost: 400, sentDate: day(4) }, "PUT"), params(c.id))
    );
    expect(moved.status).toBe(409);
    await booksBalance(A.license.id);
  });

  it("reversing a payment: admins only, once; its cases owe again", async () => {
    as(A);
    const p = await pay(A, A.lab.id, 250);
    // Nothing owed to this lab: all of it is credit
    expect(Number(p.body.allocated)).toBe(0);
    const big = (await send(A, A.lab.id, 400)).body;
    expect(Number((await getCase(big.id)).paid)).toBe(250);
    as(A, "doctor");
    expect((await inClinic(A, async () => onePayment.PATCH(req({ reason: "Entered twice" }, "PATCH"), params(p.body.id)))).status).toBe(403);
    as(A);
    expect((await inClinic(A, async () => onePayment.PATCH(req({ reason: "Entered twice" }, "PATCH"), params(p.body.id)))).status).toBe(200);
    expect(Number((await getCase(big.id)).paid)).toBe(0);
    expect((await inClinic(A, async () => onePayment.PATCH(req({ reason: "Again" }, "PATCH"), params(p.body.id)))).status).toBe(409);
    const events = await db.rawPrisma.labCaseEvent.findMany({ where: { caseId: big.id }, orderBy: { id: "asc" } });
    expect(events.map((e) => e.action)).toEqual(["sent", "payment", "payment reversed"]);
    await booksBalance(A.license.id);
  });

  it("two payments at the same moment never apply the same money twice", async () => {
    as(A);
    const lab = (await inClinic(A, async () => json(await vendors.POST(req({ name: `Busy lab ${stamp}` }))))).body;
    for (let i = 0; i < 4; i++) await send(A, lab.id, 300);
    await Promise.all([pay(A, lab.id, 500), pay(A, lab.id, 500), pay(A, lab.id, 400)]);
    const t = (await inClinic(A, () => accounts.vendorTotals([lab.id]))).get(lab.id)!;
    expect([t.billed, t.paid, t.due, t.credit]).toEqual([1200, 1400, 0, 200]);
    await booksBalance(A.license.id);
  });

  it("the Expense report counts payments on the day paid, per chamber of the work", async () => {
    as(A);
    const rows = await inClinic(A, () => accounts.labExpenses(undefined, null));
    const live = await db.rawPrisma.labPayment.aggregate({ where: { licenseId: A.license.id, reversedAt: null }, _sum: { amount: true } });
    expect(Math.round(rows.reduce((s, r) => s + r.amount, 0) * 100) / 100).toBe(Number(live._sum.amount));
    // Work sent from chamber 2 counts there
    signedIn = { ...signedIn!, activeChamberId: A.chamber2.id };
    const lab = (await inClinic(A, async () => json(await vendors.POST(req({ name: `Uttara lab ${stamp}` }))))).body;
    await send(A, lab.id, 600, { payNow: { amount: 600 } });
    const uttara = await inClinic(A, () => accounts.labExpenses(undefined, A.chamber2.id));
    expect(uttara.map((r) => [r.vendorName, r.amount, r.advance])).toEqual([[`Uttara lab ${stamp}`, 600, false]]);
    const dhanmondi = await inClinic(A, () => accounts.labExpenses(undefined, A.chamber1.id));
    expect(dhanmondi.some((r) => r.vendorId === lab.id)).toBe(false);
  });

  it("a case with payments can't be deleted; a lab with cases can't either", async () => {
    as(A);
    expect((await inClinic(A, async () => oneCase.DELETE(req(), params(A.first.id)))).status).toBe(409);
    expect((await inClinic(A, async () => oneVendor.DELETE(req(), params(A.lab.id)))).status).toBe(409);
  });

  it("another clinic can't see, use or pay this clinic's labs", async () => {
    as(B);
    expect((await pay(B, A.lab.id, 100)).status).toBe(404);
    expect((await send(B, A.lab.id, 100)).status).toBe(400);
    expect((await inClinic(B, async () => oneVendor.PUT(req({ name: "Mine now" }, "PUT"), params(A.lab.id)))).status).toBe(404);
    const list = await inClinic(B, async () => json(await vendors.GET()));
    expect(list.body.map((v: any) => v.id)).toEqual([B.lab.id]);
    // And the database itself refuses a case pointing at another clinic's lab
    await expect(
      db.withLicense(B.license.id, () =>
        db.prisma.labCase.create({ data: { caseNo: 999, patientId: B.patient.id, doctorId: B.admin.id, vendorId: A.lab.id, work: "x", sentDate: new Date() } })
      )
    ).rejects.toThrow();
  });
});
