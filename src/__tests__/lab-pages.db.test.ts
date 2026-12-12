/**
 * The lab screens and the Expense page load against a real database (their queries run).
 * Run against a throwaway database only: TEST_DATABASE_URL=postgresql://.../dental_test npm test
 */
import { describe, it, expect, beforeAll, afterAll, jest } from "@jest/globals";

const dbUrl = process.env.TEST_DATABASE_URL;
const run = dbUrl && /scratch|test/.test(dbUrl) ? describe : describe.skip;

let signedIn: Record<string, unknown> | null = null;
jest.mock("../lib/auth", () => ({ auth: async () => (signedIn ? { user: signedIn } : null) }));
jest.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirect ${to}`);
  },
  notFound: () => {
    throw new Error("notFound");
  },
  useRouter: () => ({}),
}));

// Page views are audited with the request's address; there is no request here
jest.mock("next/headers", () => ({ headers: async () => new Headers() }));
// Icons are plain components; the pages only need something to render
jest.mock("lucide-react", () => new Proxy({ __esModule: true }, { get: (t: Record<string, unknown>, k: string) => (k in t ? t[k] : () => null) }));

run("lab pages (database)", () => {
  let db: typeof import("../lib/db");
  const stamp = Date.now();
  const ids: Record<string, number> = {};

  beforeAll(async () => {
    db = await import("../lib/db");
    const license = await db.rawPrisma.license.create({ data: { clinicName: `Pages ${stamp}` } });
    ids.license = license.id;
    const admin = await db.rawPrisma.user.create({
      data: { licenseId: license.id, username: `pg${stamp}`, password: "x", firstName: "P", lastName: "G", userType: "admin", practicesAsDoctor: true },
    });
    await db.withLicense(license.id, async () => {
      const chamber = await db.prisma.chamber.create({ data: { name: "Main", isDefault: true } });
      const patient = await db.prisma.patient.create({ data: { patientNo: 1, name: "Page patient", createdBy: admin.id } });
      const vendor = await db.prisma.labVendor.create({ data: { name: "Page lab", prices: undefined } });
      const { recordPayment } = await import("../lib/lab-accounts");
      const c = await db.prisma.labCase.create({
        data: { caseNo: 1, patientId: patient.id, doctorId: admin.id, chamberId: chamber.id, vendorId: vendor.id, work: "PFM crown", cost: 350, payable: 350, sentDate: new Date() },
      });
      await db.prisma.labCaseEvent.create({ data: { caseId: c.id, action: "sent", createdBy: admin.id } });
      await db.prisma.$transaction((tx) => recordPayment(tx, { vendorId: vendor.id, chamberId: chamber.id, date: new Date(), amount: 500, method: "Cash", createdBy: admin.id }));
      // Owed and sent "today" with a time later than now (dates are saved at the clinic's
      // midday): its age was -1 and the lab's account page crashed
      await db.prisma.labCase.create({
        data: { caseNo: 2, patientId: patient.id, doctorId: admin.id, chamberId: chamber.id, vendorId: vendor.id, work: "Zirconia crown", cost: 2000, payable: 2000, sentDate: new Date(Date.now() + 6 * 3600_000) },
      });
      ids.chamber = chamber.id;
      ids.vendor = vendor.id;
      ids.case = c.id;
    });
    signedIn = { id: admin.id, userType: "admin", licenseId: license.id, activeChamberId: ids.chamber, practicesAsDoctor: true };
  });
  afterAll(async () => {
    await db.rawPrisma.$disconnect();
  });

  const load = <T,>(fn: () => Promise<T>) => db.withLicense(ids.license, fn);

  it("lab work list, case, slip, edit and new pages load", async () => {
    const list = (await import("../app/(dashboard)/dashboard/lab-work/page")).default;
    for (const tab of ["open", "trial", "all"]) expect(await load(() => list({ searchParams: Promise.resolve({ tab, q: "" }) }))).toBeTruthy();
    expect(await load(() => list({ searchParams: Promise.resolve({ q: "LAB-1" }) }))).toBeTruthy();
    const params = Promise.resolve({ id: String(ids.case) });
    expect(await load(async () => (await import("../app/(dashboard)/dashboard/lab-work/[id]/page")).default({ params }))).toBeTruthy();
    expect(await load(async () => (await import("../app/(dashboard)/dashboard/lab-work/[id]/slip/page")).default({ params }))).toBeTruthy();
    expect(await load(async () => (await import("../app/(dashboard)/dashboard/lab-work/[id]/edit/page")).default({ params }))).toBeTruthy();
    expect(await load(async () => (await import("../app/(dashboard)/dashboard/lab-work/new/page")).default({ searchParams: Promise.resolve({}) }))).toBeTruthy();
  });

  it("labs list and a lab's account load", async () => {
    expect(await load(async () => (await import("../app/(dashboard)/dashboard/lab-work/labs/page")).default())).toBeTruthy();
    const account = (await import("../app/(dashboard)/dashboard/lab-work/labs/[id]/page")).default;
    for (const show of [undefined, "all"]) {
      expect(await load(() => account({ params: Promise.resolve({ id: String(ids.vendor) }), searchParams: Promise.resolve({ show }) }))).toBeTruthy();
    }
  });

  it("the Expense page loads with lab payments in it", async () => {
    const page = (await import("../app/(dashboard)/dashboard/finance/expense/page")).default;
    expect(await load(() => page({ searchParams: Promise.resolve({}) }))).toBeTruthy();
    const { labExpenses } = await import("../lib/lab-accounts");
    const rows = await load(() => labExpenses(undefined, ids.chamber));
    // 350 paid for the case in this chamber, 150 paid ahead from this chamber
    expect(rows.map((r) => [r.amount, r.advance]).sort()).toEqual([[150, true], [350, false]]);
  });
});
