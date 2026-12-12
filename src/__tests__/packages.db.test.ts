/**
 * Packages, subscriptions, limits and what happens when a subscription ends, through the real
 * routes and database client. Run against a throwaway database only:
 * TEST_DATABASE_URL=postgresql://.../dental_test npm test
 */
import { describe, it, expect, beforeAll, afterAll, jest } from "@jest/globals";
import { NextRequest } from "next/server";

const dbUrl = process.env.TEST_DATABASE_URL;
const run = dbUrl && /scratch|test/.test(dbUrl) ? describe : describe.skip;

let signedIn: Record<string, unknown> | null = null;
jest.mock("../lib/auth", () => ({ auth: async () => (signedIn ? { user: signedIn } : null) }));

describe("package end dates", () => {
  it("counts days and months the way a person would", async () => {
    const { endDateFor } = await import("../lib/packages");
    expect(endDateFor({ durationUnit: "months", durationValue: 12 }, "2026-12-03")).toBe("2027-12-02");
    expect(endDateFor({ durationUnit: "months", durationValue: 1 }, "2026-01-01")).toBe("2026-01-31");
    expect(endDateFor({ durationUnit: "months", durationValue: 1 }, "2026-01-31")).toBe("2026-02-28");
    expect(endDateFor({ durationUnit: "months", durationValue: 1 }, "2026-03-01")).toBe("2026-03-31");
    expect(endDateFor({ durationUnit: "months", durationValue: 1 }, "2026-03-15")).toBe("2026-04-14");
    expect(endDateFor({ durationUnit: "days", durationValue: 14 }, "2026-12-03")).toBe("2026-12-16");
    expect(endDateFor({ durationUnit: "lifetime", durationValue: null }, "2026-12-03")).toBeNull();
  });

  it("stages: active, expiring, grace, expired (locked), suspended", async () => {
    const { licenseStage } = await import("../lib/license-stage");
    const now = Date.parse("2026-12-10T12:00:00");
    const at = (d: string) => licenseStage({ isActive: true, expiryDate: new Date(`${d}T23:59:59`) }, 7, now).stage;
    expect(at("2027-01-30")).toBe("active");
    expect(at("2026-12-15")).toBe("expiring");
    expect(at("2026-12-10")).toBe("expiring");
    expect(at("2026-12-05")).toBe("grace");
    expect(at("2026-12-02")).toBe("expired");
    expect(licenseStage({ isActive: false, expiryDate: null }, 7, now).stage).toBe("suspended");
    expect(licenseStage({ isActive: true, expiryDate: null }, 7, now).stage).toBe("active");
  });
});

run("packages and subscriptions (database)", () => {
  let db: typeof import("../lib/db");
  let packagesApi: typeof import("../app/api/superadmin/packages/route");
  let onePackage: typeof import("../app/api/superadmin/packages/[id]/route");
  let clinics: typeof import("../app/api/superadmin/licenses/route");
  let oneClinic: typeof import("../app/api/superadmin/licenses/[id]/route");
  let subscribe: typeof import("../app/api/superadmin/licenses/[id]/subscription/route");
  let settings: typeof import("../app/api/superadmin/settings/route");
  let patients: typeof import("../app/api/patients/route");
  let licenseCheck: typeof import("../lib/license-check");
  const stamp = Date.now();
  const superAdmin = { id: 0, userType: "superadmin", licenseId: null };
  const req = (body?: unknown, method = body === undefined ? "GET" : "POST") =>
    new NextRequest("http://localhost/api", { method, body: body === undefined ? undefined : JSON.stringify(body), headers: { "Content-Type": "application/json" } });
  const params = (id: number) => ({ params: Promise.resolve({ id: String(id) }) });
  const json = async (res: Response) => ({ status: res.status, body: await res.json() });
  const today = new Date().toLocaleDateString("en-CA");
  const P: Record<string, any> = {};
  let clinic: any;
  let admin: any;

  beforeAll(async () => {
    db = await import("../lib/db");
    packagesApi = await import("../app/api/superadmin/packages/route");
    onePackage = await import("../app/api/superadmin/packages/[id]/route");
    clinics = await import("../app/api/superadmin/licenses/route");
    oneClinic = await import("../app/api/superadmin/licenses/[id]/route");
    subscribe = await import("../app/api/superadmin/licenses/[id]/subscription/route");
    settings = await import("../app/api/superadmin/settings/route");
    patients = await import("../app/api/patients/route");
    licenseCheck = await import("../lib/license-check");
  });
  afterAll(async () => {
    await db.rawPrisma.$disconnect();
  });

  it("only the super admin manages packages", async () => {
    signedIn = { id: 1, userType: "admin", licenseId: 1 };
    expect((await packagesApi.GET()).status).toBe(403);
    expect((await packagesApi.POST(req({ name: "x" }))).status).toBe(403);
  });

  it("creates packages: a trial and a yearly plan with limits and some features", async () => {
    signedIn = superAdmin;
    const trial = await json(
      await packagesApi.POST(
        req({ name: `Trial ${stamp}`, price: 0, durationUnit: "days", durationValue: 14, maxChambers: 1, maxUsers: 2, maxPatients: 2, allFeatures: false, features: ["inventory"], isTrial: true })
      )
    );
    expect(trial.status).toBe(201);
    P.trial = trial.body;
    const pro = await json(
      await packagesApi.POST(req({ name: `Pro ${stamp}`, price: 12000, durationUnit: "months", durationValue: 12, maxChambers: 3, maxUsers: 10, maxPatients: null, allFeatures: true }))
    );
    expect(pro.status).toBe(201);
    P.pro = pro.body;
    // Names are unique; months need a number
    expect((await packagesApi.POST(req({ name: `pro ${stamp}`, price: 1, durationUnit: "lifetime", durationValue: null, maxChambers: null, maxUsers: null, maxPatients: null, allFeatures: true }))).status).toBe(409);
    expect((await packagesApi.POST(req({ name: `Bad ${stamp}`, price: 1, durationUnit: "months", durationValue: null, maxChambers: null, maxUsers: null, maxPatients: null, allFeatures: true }))).status).toBe(400);
  });

  it("a new clinic on the trial gets its terms, dates and a first subscription", async () => {
    signedIn = superAdmin;
    const made = await json(
      await clinics.POST(req({ clinicName: `Package clinic ${stamp}`, packageId: P.trial.id, admin: { username: `pk${stamp}`, firstName: "N", lastName: "K", password: "Temporary2026" } }))
    );
    expect(made.status).toBe(201);
    clinic = made.body.license;
    admin = await db.rawPrisma.user.findUniqueOrThrow({ where: { id: made.body.admin.id } });
    expect(clinic).toMatchObject({ plan: `Trial ${stamp}`, maxChambers: 1, maxUsers: 2, maxPatients: 2, allFeatures: false, features: ["inventory"] });
    expect(new Date(clinic.expiryDate).toLocaleDateString("en-CA")).toBe(
      (await import("../lib/packages")).endDateFor({ durationUnit: "days", durationValue: 14 }, today)
    );
    const detail = await json(await oneClinic.GET(req(), params(clinic.id)));
    expect(detail.body.subscriptions.map((s: any) => [s.packageName, s.kind])).toEqual([[`Trial ${stamp}`, "trial"]]);
    expect(detail.body.status).toBe("active");
    expect(await licenseCheck.clinicAccess(clinic.id)).toMatchObject({ active: true, readOnly: false, features: ["inventory"] });
  });

  it("the patient limit stops the next patient, with a clear message", async () => {
    signedIn = { id: admin.id, userType: "admin", licenseId: clinic.id };
    const add = (name: string) => db.withLicense(clinic.id, async () => json(await patients.POST(req({ name, phone: "01711111111", gender: "Male", age: 30 }))));
    expect((await add("First")).status).toBe(201);
    expect((await add("Second")).status).toBe(201);
    const third = await add("Third");
    expect(third.status).toBe(403);
    expect(third.body.error).toMatch(/allows 2 patients/);
  });

  it("renewing onto the yearly plan continues from the trial's end and lifts the limits", async () => {
    signedIn = superAdmin;
    const before = await db.rawPrisma.license.findUniqueOrThrow({ where: { id: clinic.id } });
    const r = await json(await subscribe.POST(req({ packageId: P.pro.id, start: "renew", price: 10000, note: "Launch discount" }), params(clinic.id)));
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ packageName: `Pro ${stamp}`, price: 10000, kind: "change", note: "Launch discount" });
    const after = await db.rawPrisma.license.findUniqueOrThrow({ where: { id: clinic.id } });
    const nextDay = new Date(before.expiryDate!.getTime() + 86400_000).toLocaleDateString("en-CA");
    expect(after.startDate.toLocaleDateString("en-CA")).toBe(nextDay);
    expect(after).toMatchObject({ plan: `Pro ${stamp}`, maxChambers: 3, maxUsers: 10, maxPatients: null, allFeatures: true });
    // And the clinic can add patients again
    signedIn = { id: admin.id, userType: "admin", licenseId: clinic.id };
    expect((await db.withLicense(clinic.id, async () => patients.POST(req({ name: "Third", phone: "01711111112", gender: "Female", age: 40 })))).status).toBe(201);
  });

  it("changing a package doesn't change what clinics already bought", async () => {
    signedIn = superAdmin;
    const edited = await onePackage.PUT(
      req({ name: `Pro ${stamp}`, price: 15000, durationUnit: "months", durationValue: 12, maxChambers: 1, maxUsers: 1, maxPatients: 1, allFeatures: true }, "PUT"),
      params(P.pro.id)
    );
    expect(edited.status).toBe(200);
    expect(await db.rawPrisma.license.findUniqueOrThrow({ where: { id: clinic.id } })).toMatchObject({ maxChambers: 3, maxUsers: 10 });
    // A package that has been sold can't be deleted
    expect((await onePackage.DELETE(req(), params(P.pro.id))).status).toBe(409);
  });

  it("after the end date: grace keeps working, then the clinic is locked until renewed", async () => {
    signedIn = superAdmin;
    const end = (daysAgo: number) => new Date(Date.now() - daysAgo * 86400_000).toLocaleDateString("en-CA");
    // 3 days ago, 7 grace days: still working
    await oneClinic.PATCH(req({ expiryDate: end(3) }, "PATCH"), params(clinic.id));
    expect((await licenseCheck.checkLicense(clinic.id)).stage).toBe("grace");
    await db.withLicense(clinic.id, () => db.prisma.chamber.create({ data: { name: "In grace" } }));
    // 10 days ago: locked. Nobody signs in, and a session still open can't change anything
    await oneClinic.PATCH(req({ expiryDate: end(10) }, "PATCH"), params(clinic.id));
    expect(await licenseCheck.clinicAccess(clinic.id)).toMatchObject({ active: false });
    expect(await licenseCheck.isLicenseActive(clinic.id)).toBe(false);
    expect((await licenseCheck.checkLicense(clinic.id)).message).toMatch(/grace period is over/);
    await expect(db.withLicense(clinic.id, () => db.prisma.chamber.create({ data: { name: "Locked" } }))).rejects.toThrow(/subscription has ended/);
    // Nothing is deleted
    expect(await db.withLicense(clinic.id, () => db.prisma.patient.count())).toBe(3);
    // More grace days bring it back
    expect((await settings.PUT(req({ graceDays: 30 }, "PUT"))).status).toBe(200);
    expect((await licenseCheck.checkLicense(clinic.id)).stage).toBe("grace");
    await db.withLicense(clinic.id, () => db.prisma.chamber.create({ data: { name: "Grace again" } }));
    await settings.PUT(req({ graceDays: 7 }, "PUT"));
    // Renewing today ends read-only at once
    await oneClinic.PATCH(req({ expiryDate: end(10) }, "PATCH"), params(clinic.id));
    await subscribe.POST(req({ packageId: P.pro.id, start: "renew" }), params(clinic.id));
    expect(await licenseCheck.clinicAccess(clinic.id)).toMatchObject({ active: true });
    const renewed = await db.rawPrisma.license.findUniqueOrThrow({ where: { id: clinic.id } });
    expect(renewed.startDate.toLocaleDateString("en-CA")).toBe(today);
  });

  it("existing clinics (terms from before packages) move onto a package in one go", async () => {
    signedIn = superAdmin;
    const old = await db.rawPrisma.license.create({ data: { clinicName: `Old clinic ${stamp}`, plan: "professional", maxChambers: 9 } });
    await db.rawPrisma.subscription.create({ data: { licenseId: old.id, packageName: "professional", startDate: new Date(), kind: "legacy" } });
    const listed = await json(await packagesApi.GET());
    expect(listed.body[0].legacyClinics).toBeGreaterThanOrEqual(1);
    const applyLegacy = await import("../app/api/superadmin/packages/[id]/apply-legacy/route");
    const moved = await json(await applyLegacy.POST(req(), params(P.pro.id)));
    expect(moved.status).toBe(200);
    expect(moved.body.moved).toBeGreaterThanOrEqual(1);
    const after = await db.rawPrisma.license.findUniqueOrThrow({ where: { id: old.id } });
    // The package as it is now (an earlier step lowered it to 1 chamber)
    expect(after).toMatchObject({ plan: `Pro ${stamp}`, maxChambers: 1 });
    expect(after.startDate.toLocaleDateString("en-CA")).toBe(today);
    // Moved clinics are no longer offered for moving
    expect((await import("../lib/packages")).legacyClinicIds()).resolves.not.toContain(old.id);
    // The clinic that was already on a package was not touched
    expect((await db.rawPrisma.license.findUniqueOrThrow({ where: { id: clinic.id } })).plan).toBe(`Pro ${stamp}`);
  });

  it("the clinic list shows each clinic's stage and usage", async () => {
    signedIn = superAdmin;
    const list = await json(await clinics.GET());
    const mine = list.body.find((c: any) => c.id === clinic.id);
    expect(mine).toMatchObject({ status: "active", patients: 3, activeUsers: 1, chambers: 2 });
  });
});
