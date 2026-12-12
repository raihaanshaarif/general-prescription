/**
 * Bill adjustments (discount, waiver, correction) and write-offs: they come off the bills
 * themselves, so the bill, the patient's ledger and every due figure agree.
 * Run against a throwaway database only: TEST_DATABASE_URL=postgresql://.../dental_test npm test
 */
import { describe, it, expect, beforeAll, afterAll, jest } from "@jest/globals";
import { NextRequest } from "next/server";

const dbUrl = process.env.TEST_DATABASE_URL;
const run = dbUrl && /scratch|test/.test(dbUrl) ? describe : describe.skip;

let signedIn: Record<string, unknown> | null = null;
jest.mock("../lib/auth", () => ({ auth: async () => (signedIn ? { user: signedIn } : null) }));

run("bill adjustments and write-offs (database)", () => {
  let db: typeof import("../lib/db");
  let ledgerLib: typeof import("../lib/ledger");
  let requestRoute: typeof import("../app/api/bill/[id]/adjustment/route");
  let decideRoute: typeof import("../app/api/bill-adjustment/[id]/approve/route");
  let listRoute: typeof import("../app/api/bill-adjustment/route");
  let writeOffRoute: typeof import("../app/api/patient/[id]/write-off/route");
  const stamp = Date.now();
  let license = 0;
  let ledgerId = 0;
  let patientId = 0;
  const users: Record<string, Record<string, unknown>> = {};
  const bills: number[] = [];

  const inClinic = <T,>(fn: () => Promise<T>) => db.withLicense(license, fn);
  const call = async (who: string, fn: () => Promise<Response>) => {
    signedIn = users[who];
    const res = await inClinic(fn);
    return { status: res.status, body: (await res.json()) as Record<string, any> };
  };
  const req = (url: string, method: string, body?: unknown) =>
    new NextRequest(`http://localhost${url}`, { method, body: body ? JSON.stringify(body) : undefined, headers: { "Content-Type": "application/json" } });
  const id = (n: number) => ({ params: Promise.resolve({ id: String(n) }) });
  const bill = (n: number) => inClinic(() => db.prisma.bill.findUniqueOrThrow({ where: { id: bills[n] } }));
  const ledger = () => inClinic(() => db.prisma.patientLedger.findUniqueOrThrow({ where: { id: ledgerId } }));
  const ask = (who: string, n: number, amount: number, type = "discount") =>
    call(who, () => requestRoute.POST(req(`/api/bill/${bills[n]}/adjustment`, "POST", { adjustmentType: type, adjustmentAmount: amount, adjustmentReason: "Agreed with the patient" }), id(bills[n])));

  beforeAll(async () => {
    db = await import("../lib/db");
    ledgerLib = await import("../lib/ledger");
    requestRoute = await import("../app/api/bill/[id]/adjustment/route");
    decideRoute = await import("../app/api/bill-adjustment/[id]/approve/route");
    listRoute = await import("../app/api/bill-adjustment/route");
    writeOffRoute = await import("../app/api/patient/[id]/write-off/route");
    license = (await db.rawPrisma.license.create({ data: { clinicName: `Adjust ${stamp}` } })).id;
    const mk = (name: string, userType: "admin" | "doctor") =>
      db.rawPrisma.user.create({ data: { licenseId: license, username: `${name}${stamp}`, password: "x", firstName: name, lastName: "T", userType } });
    const admin = await mk("adjadmin", "admin");
    const doc = await mk("adjdoc", "doctor");
    const doc2 = await mk("adjdoc2", "doctor");
    users.admin = { id: admin.id, userType: "admin", licenseId: license };
    users.doc = { id: doc.id, userType: "doctor", licenseId: license };
    users.doc2 = { id: doc2.id, userType: "doctor", licenseId: license };
    await inClinic(async () => {
      const patient = await db.prisma.patient.create({ data: { name: "Adjust patient", patientNo: 1, createdBy: doc.id } });
      patientId = patient.id;
      ledgerId = (await db.prisma.patientLedger.create({ data: { patientId } })).id;
      // Three bills of 1000, oldest first
      for (let i = 0; i < 3; i++) {
        const b = await db.prisma.bill.create({
          data: {
            billNumber: `ADJ-${stamp}-${i}`, patientId, ledgerId, treatmentType: "treatment_plan", treatmentDescription: `Bill ${i}`,
            treatmentStartDate: new Date(), subtotal: 1000, netAmount: 1000, dueAmount: 1000, createdAt: new Date(Date.now() - (3 - i) * 86_400_000),
          },
        });
        bills.push(b.id);
      }
      await db.prisma.$transaction((tx) => ledgerLib.syncLedgerTotals(tx, ledgerId));
    });
  });
  afterAll(async () => {
    await db.rawPrisma.$disconnect();
  });

  it("a doctor's request waits; nothing changes until an admin approves it", async () => {
    const asked = await ask("doc", 0, 200);
    expect(asked.status).toBe(200);
    expect(asked.body).toMatchObject({ applied: false, adjustment: { status: "pending" } });
    expect((await bill(0)).dueAmount).toBe(1000);
    // One request per bill at a time
    expect((await ask("doc", 0, 50)).status).toBe(400);

    // The doctor sees it but can't decide; another doctor doesn't see it; the admin can decide
    const list = (who: string, q = "") => call(who, () => listRoute.GET(req(`/api/bill-adjustment${q}`, "GET")));
    expect((await list("doc")).body).toMatchObject([{ amount: 200, canDecide: false, bill: { due: 1000 } }]);
    expect((await list("doc2")).body).toEqual([]);
    const forAdmin = (await list("admin", `?patientId=${patientId}`)).body as any[];
    expect(forAdmin).toMatchObject([{ amount: 200, canDecide: true }]);

    const adjustmentId = forAdmin[0].id;
    expect((await call("doc", () => decideRoute.PUT(req("/x", "PUT", {}), id(adjustmentId)))).status).toBe(403);
    expect((await call("admin", () => decideRoute.PUT(req("/x", "PUT", {}), id(adjustmentId)))).status).toBe(200);
    expect(await bill(0)).toMatchObject({ dueAmount: 800, paidAmount: 0, billStatus: "partial" });
    expect((await ledger()).totalDueAmount).toBe(2800);
    // A second click does nothing more
    expect((await call("admin", () => decideRoute.PUT(req("/x", "PUT", {}), id(adjustmentId)))).status).toBe(400);
    expect((await bill(0)).dueAmount).toBe(800);
    expect((await list("admin", "?status=decided")).body).toMatchObject([{ status: "approved", amount: 200 }]);
  });

  it("a rejected request changes nothing and needs a reason", async () => {
    const asked = await ask("doc", 1, 300, "waiver");
    const adjustmentId = asked.body.adjustment.id;
    expect((await call("admin", () => decideRoute.DELETE(req("/x", "DELETE", {}), id(adjustmentId)))).status).toBe(400);
    expect((await call("admin", () => decideRoute.DELETE(req("/x", "DELETE", { rejectionReason: "Not agreed" }), id(adjustmentId)))).status).toBe(200);
    expect(await bill(1)).toMatchObject({ dueAmount: 1000, billStatus: "open" });
  });

  it("an admin's own adjustment is applied at once, and paying the rest settles the bill", async () => {
    const asked = await ask("admin", 0, 300, "correction");
    expect(asked.body).toMatchObject({ applied: true, adjustment: { status: "approved" } });
    expect(await bill(0)).toMatchObject({ dueAmount: 500, billStatus: "partial" });
    // More than is due is refused
    expect((await ask("admin", 0, 501)).status).toBe(400);

    await inClinic(() => ledgerLib.recordBillPayment({ billId: bills[0], amount: 500, paymentMethod: "Cash", paymentDate: new Date(), userId: users.admin.id as number }));
    // 1000 billed, 500 paid, 500 taken off: nothing due, so it is settled (not left "partial")
    expect(await bill(0)).toMatchObject({ dueAmount: 0, paidAmount: 500, billStatus: "settled" });
    expect((await ledger()).totalDueAmount).toBe(2000);
  });

  it("a write-off comes off the bills, oldest first, and is not counted twice", async () => {
    const writeOff = (who: string, totalAmount: number) =>
      call(who, () => writeOffRoute.POST(req(`/api/patient/${patientId}/write-off`, "POST", { totalAmount, reason: "Cannot pay", category: "bad-debt" }), id(patientId)));
    expect((await writeOff("doc", 100)).status).toBe(403);
    expect((await writeOff("admin", 2500)).status).toBe(400); // only 2000 is due
    expect((await writeOff("admin", 1400)).status).toBe(200);

    // Bill 1 (older) is cleared, bill 2 keeps 600
    expect(await bill(1)).toMatchObject({ dueAmount: 0, billStatus: "written-off" });
    expect(await bill(2)).toMatchObject({ dueAmount: 600, billStatus: "partial" });
    expect(await ledger()).toMatchObject({ totalDueAmount: 600, totalWrittenOffAmount: 1400 });
    const parts = await inClinic(() => db.prisma.billAdjustment.findMany({ where: { ledgerId, adjustmentType: "write-off" }, orderBy: { id: "asc" } }));
    expect(parts.map((p) => [p.billId, Number(p.adjustmentAmount), p.status])).toEqual([[bills[1], 1000, "approved"], [bills[2], 400, "approved"]]);
    // Write-offs are not listed as requests
    const decided = (await call("admin", () => listRoute.GET(req("/api/bill-adjustment?status=decided", "GET")))).body as any[];
    expect(decided.some((d) => d.type === "write-off")).toBe(false);

    // The patient-due figure used by lists and reports agrees with the ledger
    const { getPatientDues } = await import("../lib/patient-dues");
    expect(await inClinic(() => getPatientDues([patientId]))).toEqual({ [patientId]: 600 });

    // Paying part of what is left: the write-off is not taken off a second time
    await inClinic(() => ledgerLib.recordBillPayment({ billId: bills[2], amount: 100, paymentMethod: "Cash", paymentDate: new Date(), userId: users.admin.id as number }));
    expect((await ledger()).totalDueAmount).toBe(500);
    // No more can be paid on the written-off bill
    await expect(
      inClinic(() => ledgerLib.recordBillPayment({ billId: bills[1], amount: 1, paymentMethod: "Cash", paymentDate: new Date(), userId: users.admin.id as number }))
    ).rejects.toBeInstanceOf(ledgerLib.PaymentError);
  });
});
