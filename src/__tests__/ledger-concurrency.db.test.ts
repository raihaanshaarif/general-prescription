/**
 * DB-backed tests for money, access and rate limiting.
 * Run against a throwaway database only: TEST_DATABASE_URL=postgresql://.../dental_test npm test
 */
import { describe, it, expect, beforeAll, afterAll } from "@jest/globals";

const dbUrl = process.env.TEST_DATABASE_URL;
const run = dbUrl && /scratch|test/.test(dbUrl) ? describe : describe.skip;

run("ledger, access and rate limits (database)", () => {
  // Imported lazily so the suite is skippable without a database.
  let prisma: typeof import("../lib/db").prisma;
  let ledger: typeof import("../lib/ledger");
  let access: typeof import("../lib/access");
  let limits: typeof import("../lib/rate-limit");
  // Clinic data is only read and written for a clinic; these tests work as clinic 1
  const inClinic = async <T>(fn: () => Promise<T>) => (await import("../lib/db")).withLicense(1, fn);
  const stamp = Date.now();
  let docA: any, docB: any, staffA: any, patient: any, billId: number;

  beforeAll(() => inClinic(async () => {
    ({ prisma } = await import("../lib/db"));
    ledger = await import("../lib/ledger");
    access = await import("../lib/access");
    limits = await import("../lib/rate-limit");
    const mk = (u: string, userType: any, doctorId?: number) =>
      prisma.user.create({ data: { username: `${u}${stamp}`, password: "x", firstName: u, lastName: "T", userType, status: "active", doctorId } });
    docA = await mk("docA", "doctor");
    docB = await mk("docB", "doctor");
    staffA = await mk("staffA", "staff", docA.id);
    patient = await prisma.patient.create({ data: { name: "P", createdBy: docA.id, patientNo: 900000000 + (stamp % 99999999) } });
    const l = await prisma.patientLedger.create({ data: { patientId: patient.id } });
    const bill = await prisma.bill.create({
      data: {
        billNumber: `B-${stamp}`, patientId: patient.id, ledgerId: l.id, treatmentType: "treatment_plan",
        treatmentDescription: "t", treatmentStartDate: new Date(), subtotal: 100, netAmount: 100, dueAmount: 100,
      },
    });
    billId = bill.id;
  }));

  afterAll(() => inClinic(async () => {
    await prisma?.$disconnect();
  }));

  it("lets the owning doctor, their staff and admins see a patient, but not another doctor", () => inClinic(async () => {
    expect(await access.canAccessPatient(docA, patient.id)).toBe(true);
    expect(await access.canAccessPatient(staffA, patient.id)).toBe(true);
    expect(await access.canAccessPatient(docB, patient.id)).toBe(false);
    expect(await access.canAccessPatient({ userType: "admin" }, patient.id)).toBe(true);
  }));

  it("accepts exactly one of two simultaneous payments that together exceed the due", () => inClinic(async () => {
    const pay = () => ledger.recordBillPayment({ billId, amount: 60.1, paymentMethod: "Cash", paymentDate: new Date(), userId: docA.id });
    const results = await Promise.allSettled([pay(), pay()]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect(rejected.reason).toBeInstanceOf(ledger.PaymentError);
  }));

  it("settles to exactly zero with decimal money and keeps the ledger in sync", () => inClinic(async () => {
    await ledger.recordBillPayment({ billId, amount: 39.9, paymentMethod: "Cash", paymentDate: new Date(), userId: docA.id });
    const after = await prisma.bill.findUniqueOrThrow({ where: { id: billId }, include: { ledger: true } });
    expect(after.paidAmount).toBe(100);
    expect(after.dueAmount).toBe(0);
    expect(after.billStatus).toBe("settled");
    expect(after.ledger.totalPaidAmount).toBe(100);
    expect(after.ledger.totalDueAmount).toBe(0);
  }));

  it("hides soft-deleted patients", () => inClinic(async () => {
    await prisma.patient.update({ where: { id: patient.id }, data: { deletedAt: new Date() } });
    expect(await access.canAccessPatient({ userType: "admin" }, patient.id)).toBe(false);
  }));

  it("rate-limits per key atomically under concurrency", () => inClinic(async () => {
    const key = `test:${stamp}`;
    const results = await Promise.all(Array.from({ length: 8 }, () => limits.rateLimit(key, { windowMs: 60_000, maxRequests: 5 })));
    expect(results.filter((r) => r.allowed)).toHaveLength(5);
    expect(await limits.isRateLimited(key, 5)).toBe(true);
  }));
});
