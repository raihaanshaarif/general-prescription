/**
 * The super admin panel's API: creating, listing, editing and suspending clinics.
 * Runs the real route handlers and database client with a signed-in user stubbed in.
 * Run against a throwaway database only: TEST_DATABASE_URL=postgresql://.../dental_test npm test
 */
import { describe, it, expect, beforeAll, afterAll, jest } from "@jest/globals";
import { NextRequest } from "next/server";

const dbUrl = process.env.TEST_DATABASE_URL;
const run = dbUrl && /scratch|test/.test(dbUrl) ? describe : describe.skip;

// Who is signed in for the next request
let signedIn: Record<string, unknown> | null = null;
jest.mock("../lib/auth", () => ({ auth: async () => (signedIn ? { user: signedIn } : null) }));

run("super admin clinics (database)", () => {
  let db: typeof import("../lib/db");
  let list: typeof import("../app/api/superadmin/licenses/route");
  let one: typeof import("../app/api/superadmin/licenses/[id]/route");
  let admins: typeof import("../app/api/superadmin/licenses/[id]/admins/route");
  let licenseCheck: typeof import("../lib/license-check");
  const stamp = Date.now();
  const superAdmin = { id: 0, userType: "superadmin", licenseId: null };

  const req = (body?: unknown) =>
    new NextRequest("http://localhost/api", {
      method: body === undefined ? "GET" : "POST",
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
    });
  const params = (id: number) => ({ params: Promise.resolve({ id: String(id) }) });
  const newClinic = (suffix: string, extra: Record<string, unknown> = {}) => ({
    clinicName: `Bright Smile ${suffix}`,
    plan: "basic",
    expiryDate: "2099-12-31",
    maxChambers: 2,
    maxUsers: 5,
    admin: { username: `owner${suffix}`, firstName: "Nadia", lastName: "Karim", password: "Temporary2026" },
    ...extra,
  });

  beforeAll(async () => {
    db = await import("../lib/db");
    list = await import("../app/api/superadmin/licenses/route");
    one = await import("../app/api/superadmin/licenses/[id]/route");
    admins = await import("../app/api/superadmin/licenses/[id]/admins/route");
    licenseCheck = await import("../lib/license-check");
  });
  afterAll(async () => {
    await db.rawPrisma.$disconnect();
  });

  it("only the super admin may use it", async () => {
    signedIn = null;
    expect((await list.GET()).status).toBe(401);
    signedIn = { id: 1, userType: "admin", licenseId: 1 };
    expect((await list.GET()).status).toBe(403);
    expect((await list.POST(req(newClinic(`x${stamp}`)))).status).toBe(403);
    expect((await one.PATCH(req({ isActive: false }), params(1))).status).toBe(403);
  });

  let clinicId = 0;
  it("creates a clinic with its settings and the owner's admin login, all at once", async () => {
    signedIn = superAdmin;
    const res = await list.POST(req(newClinic(`${stamp}`)));
    expect(res.status).toBe(201);
    const { license, admin } = await res.json();
    clinicId = license.id;
    expect(license).toMatchObject({ clinicName: `Bright Smile ${stamp}`, plan: "basic", maxChambers: 2, maxUsers: 5, isActive: true });
    const owner = await db.rawPrisma.user.findUniqueOrThrow({ where: { id: admin.id } });
    expect(owner).toMatchObject({ licenseId: clinicId, userType: "admin", mustChangePassword: false, status: "active" });
    expect(owner.password).not.toBe("Temporary2026");
    // The clinic sees its own name on its prescriptions and receipts from the start
    const settings = await db.withLicense(clinicId, () => db.prisma.settings.findFirst());
    expect(settings?.companyName).toBe(`Bright Smile ${stamp}`);
    expect(await licenseCheck.isLicenseActive(clinicId)).toBe(true);
  });

  it("refuses a taken username, a weak password and bad limits, creating nothing", async () => {
    signedIn = superAdmin;
    const before = await db.rawPrisma.license.count();
    const taken = await list.POST(req(newClinic(`dup${stamp}`, { admin: { username: `owner${stamp}`, firstName: "A", lastName: "B", password: "Another2026x" } })));
    expect(taken.status).toBe(409);
    const weak = await list.POST(req(newClinic(`weak${stamp}`, { admin: { username: `weak${stamp}`, firstName: "A", lastName: "B", password: "short1" } })));
    expect(weak.status).toBe(400);
    expect((await weak.json()).error).toMatch(/at least 8/);
    const zero = await list.POST(req(newClinic(`zero${stamp}`, { maxChambers: 0 })));
    expect(zero.status).toBe(400);
    expect(await db.rawPrisma.license.count()).toBe(before);
  });

  it("lists every clinic with its state and usage", async () => {
    signedIn = superAdmin;
    await db.withLicense(clinicId, () => db.prisma.chamber.create({ data: { name: "Main" } }));
    const rows = await (await list.GET()).json();
    const row = rows.find((r: { id: number }) => r.id === clinicId);
    expect(row).toMatchObject({ status: "active", chambers: 1, activeUsers: 1, patients: 0, maxChambers: 2 });
  });

  it("suspends a clinic at once, and reactivates it", async () => {
    signedIn = superAdmin;
    const off = await one.PATCH(req({ isActive: false, disabledMessage: "Payment overdue" }), params(clinicId));
    expect(off.status).toBe(200);
    expect(await licenseCheck.isLicenseActive(clinicId)).toBe(false);
    expect((await licenseCheck.checkLicense(clinicId)).message).toBe("Payment overdue");
    const detail = await (await one.GET(req(), params(clinicId))).json();
    expect(detail.status).toBe("suspended");
    await one.PATCH(req({ isActive: true }), params(clinicId));
    expect(await licenseCheck.isLicenseActive(clinicId)).toBe(true);
  });

  it("long past its end date (grace over) a clinic is locked; the end day itself still works", async () => {
    signedIn = superAdmin;
    await one.PATCH(req({ expiryDate: "2020-01-31" }), params(clinicId));
    expect(await licenseCheck.checkLicense(clinicId)).toMatchObject({ expired: true, active: false, stage: "expired" });
    const today = new Date().toLocaleDateString("en-CA");
    await one.PATCH(req({ expiryDate: today }), params(clinicId));
    expect((await licenseCheck.checkLicense(clinicId)).active).toBe(true);
    await one.PATCH(req({ expiryDate: null }), params(clinicId));
    expect((await licenseCheck.checkLicense(clinicId)).active).toBe(true);
  });

  it("a lowered limit stops new chambers but removes none", async () => {
    signedIn = superAdmin;
    await one.PATCH(req({ maxChambers: 1 }), params(clinicId));
    signedIn = { id: 0, userType: "admin", licenseId: clinicId };
    const problem = await db.withLicense(clinicId, () => licenseCheck.licenseLimitProblem("chambers"));
    expect(problem).toMatch(/allows 1 chamber/);
    expect(await db.rawPrisma.chamber.count({ where: { licenseId: clinicId } })).toBe(1);
  });

  it("adds another admin login to a clinic", async () => {
    signedIn = superAdmin;
    const res = await admins.POST(req({ username: `second${stamp}`, firstName: "Imran", lastName: "Ali", password: "Temporary2026" }), params(clinicId));
    expect(res.status).toBe(201);
    const detail = await (await one.GET(req(), params(clinicId))).json();
    expect(detail.admins.map((a: { username: string }) => a.username)).toEqual([`owner${stamp}`, `second${stamp}`]);
    expect((await admins.POST(req({ username: `third${stamp}`, firstName: "A", lastName: "B", password: "Temporary2026" }), params(999999))).status).toBe(404);
  });

  it("a clinic's admin is also its doctor by default, and is linked to each chamber they open", async () => {
    signedIn = superAdmin;
    const chambers = await import("../app/api/chambers/route");
    const access = await import("../lib/access");
    const { license, admin } = await (await list.POST(req(newClinic(`doc${stamp}`, { maxChambers: 5 })))).json();
    const owner = await db.rawPrisma.user.findUniqueOrThrow({ where: { id: admin.id } });
    expect(owner).toMatchObject({ userType: "admin", practicesAsDoctor: true });
    // A manager who doesn't see patients: the box unticked
    const manager = await (
      await admins.POST(req({ username: `mgr${stamp}`, firstName: "M", lastName: "G", password: "Temporary2026", practicesAsDoctor: false }), params(license.id))
    ).json();
    expect(manager.practicesAsDoctor).toBe(false);
    const detail = await (await one.GET(req(), params(license.id))).json();
    expect(detail.admins.map((a: any) => [a.username, a.practicesAsDoctor])).toEqual([[`ownerdoc${stamp}`, true], [`mgr${stamp}`, false]]);

    const openChamber = (who: Record<string, unknown>, name: string) => {
      signedIn = { licenseId: license.id, userType: "admin", ...who };
      return db.withLicense(license.id, () => chambers.POST(req({ name })));
    };
    const first = await openChamber({ id: owner.id, practicesAsDoctor: true }, "Dhanmondi");
    expect(first.status).toBe(201);
    const firstId = (await first.json()).id;
    const second = await (await openChamber({ id: manager.id, practicesAsDoctor: false }, "Uttara")).json();
    const links = await db.rawPrisma.doctorChamber.findMany({ where: { licenseId: license.id }, select: { doctorId: true, chamberId: true } });
    expect(links).toEqual([{ doctorId: owner.id, chamberId: firstId }]);
    expect(second.id).not.toBe(firstId);
    // ... and is offered wherever a doctor is picked
    const doctors = await db.withLicense(license.id, () => db.prisma.user.findMany({ where: access.DOCTOR_WHERE, select: { id: true } }));
    expect(doctors.map((d) => d.id)).toEqual([owner.id]);
  });
});
