/**
 * The super admin back office: roles, staff, two-factor sign-in, clinic notes and logins,
 * announcements, the dashboard and the finance reports. Run against a throwaway database only:
 * TEST_DATABASE_URL=postgresql://.../dental_test npm test
 */
import { describe, it, expect, beforeAll, afterAll, jest } from "@jest/globals";
import { NextRequest } from "next/server";

const dbUrl = process.env.TEST_DATABASE_URL;
const run = dbUrl && /scratch|test/.test(dbUrl) ? describe : describe.skip;

let signedIn: Record<string, unknown> | null = null;
jest.mock("../lib/auth", () => ({ auth: async () => (signedIn ? { user: signedIn } : null) }));

describe("authenticator codes", () => {
  it("match the RFC 6238 test values", async () => {
    const { base32Encode, totpCode, verifyTotp } = await import("../lib/totp");
    const secret = base32Encode(new TextEncoder().encode("12345678901234567890"));
    expect(await totpCode(secret, 59_000, 8)).toBe("94287082");
    expect(await totpCode(secret, 1111111109_000, 8)).toBe("07081804");
    expect(await totpCode(secret, 2000000000_000, 8)).toBe("69279037");
    const now = await totpCode(secret, 1_700_000_000_000);
    expect(await verifyTotp(secret, now, 1_700_000_000_000)).toBe(true);
    expect(await verifyTotp(secret, now, 1_700_000_000_000 + 30_000)).toBe(true);
    expect(await verifyTotp(secret, now, 1_700_000_000_000 + 120_000)).toBe(false);
    expect(await verifyTotp(secret, "12ab56")).toBe(false);
  });

  it("roles: what each may use", async () => {
    const { canUse } = await import("../lib/platform-roles");
    expect([canUse(null, "staff"), canUse("manager", "staff"), canUse("manager", "billing")]).toEqual([true, false, true]);
    expect([canUse("finance", "billing"), canUse("finance", "packages"), canUse("finance", "support")]).toEqual([true, false, false]);
    expect([canUse("support", "support"), canUse("support", "billing"), canUse("support", "clinicUsers")]).toEqual([true, false, true]);
  });
});

run("super admin back office (database)", () => {
  let db: typeof import("../lib/db");
  const stamp = Date.now();
  const req = (body?: unknown, method = body === undefined ? "GET" : "POST") =>
    new NextRequest("http://localhost/api", { method, body: body === undefined ? undefined : JSON.stringify(body), headers: { "Content-Type": "application/json" } });
  const params = (p: Record<string, number>) => ({ params: Promise.resolve(Object.fromEntries(Object.entries(p).map(([k, v]) => [k, String(v)]))) as any });
  const json = async (res: Response) => ({ status: res.status, body: await res.json() });
  let owner: any;
  let clinic: any;
  let clinicAdmin: any;
  const as = (u: any, role: string | null = u.platformRole ?? null) => (signedIn = { id: u.id, userType: "superadmin", licenseId: null, platformRole: role });

  beforeAll(async () => {
    db = await import("../lib/db");
    owner = await db.rawPrisma.user.create({ data: { licenseId: null, username: `own${stamp}`, password: "x", firstName: "Main", lastName: "Owner", userType: "superadmin" } });
    clinic = await db.rawPrisma.license.create({ data: { clinicName: `Office clinic ${stamp}`, plan: `Year ${stamp}`, expiryDate: new Date(Date.now() + 20 * 86400_000), maxPatients: 10 } });
    await db.rawPrisma.subscription.create({
      data: { licenseId: clinic.id, packageName: `Year ${stamp}`, price: 12000, startDate: new Date(Date.now() - 345 * 86400_000), endDate: new Date(Date.now() + 20 * 86400_000), kind: "new" },
    });
    clinicAdmin = await db.rawPrisma.user.create({ data: { licenseId: clinic.id, username: `ca${stamp}`, password: "x", firstName: "C", lastName: "A", userType: "admin" } });
    for (let i = 1; i <= 9; i++) await db.rawPrisma.patient.create({ data: { licenseId: clinic.id, patientNo: i, name: `P${i}`, createdBy: clinicAdmin.id } });
  });
  afterAll(async () => {
    await db.rawPrisma.$disconnect();
  });

  it("the owner adds staff with roles; roles limit what they can do", async () => {
    const staff = await import("../app/api/superadmin/staff/route");
    as(owner);
    const fin = await json(await staff.POST(req({ username: `fin${stamp}`, firstName: "F", lastName: "N", password: "Temporary2026", platformRole: "finance" })));
    expect(fin.status).toBe(201);
    expect(fin.body).toMatchObject({ platformRole: "finance", mustChangePassword: false });
    // Finance: billing yes, packages and staff no
    as(fin.body, "finance");
    expect((await (await import("../app/api/superadmin/billing/route")).GET(new NextRequest("http://localhost/api"))).status).toBe(200);
    expect((await (await import("../app/api/superadmin/packages/route")).POST(req({ name: "x" }))).status).toBe(403);
    expect((await staff.GET()).status).toBe(403);
    expect((await (await import("../app/api/superadmin/support/route")).POST(req({ licenseId: clinic.id }))).status).toBe(403);
  });

  it("there is always an owner, and nobody demotes or turns off themselves", async () => {
    const one = await import("../app/api/superadmin/staff/[id]/route");
    as(owner);
    expect((await one.PATCH(req({ action: "role", platformRole: "support" }, "PATCH"), params({ id: owner.id }))).status).toBe(409);
    expect((await one.PATCH(req({ action: "turn-off" }, "PATCH"), params({ id: owner.id }))).status).toBe(409);
  });

  it("two-factor: set up with a code from the app, then turned off by the owner for a lost phone", async () => {
    const tf = await import("../app/api/superadmin/account/two-factor/route");
    const { totpCode } = await import("../lib/totp");
    const support = await db.rawPrisma.user.create({ data: { licenseId: null, username: `sup${stamp}`, password: "x", firstName: "S", lastName: "P", userType: "superadmin", platformRole: "support" } });
    as(support);
    const setup = await json(await tf.GET());
    expect(setup.body.enabled).toBe(false);
    expect(setup.body.qr).toMatch(/^data:image\/png;base64,/);
    expect((await tf.POST(req({ code: "000000" }))).status).toBe(400);
    expect((await tf.POST(req({ code: await totpCode(setup.body.secret) }))).status).toBe(200);
    expect((await db.rawPrisma.user.findUniqueOrThrow({ where: { id: support.id } })).totpEnabled).toBe(true);
    as(owner);
    const one = await import("../app/api/superadmin/staff/[id]/route");
    expect((await one.PATCH(req({ action: "reset-two-factor" }, "PATCH"), params({ id: support.id }))).status).toBe(200);
    expect(await db.rawPrisma.user.findUniqueOrThrow({ where: { id: support.id } })).toMatchObject({ totpEnabled: false, totpSecret: null });
  });

  it("notes about a clinic, and help with its logins (recorded for the platform only)", async () => {
    const notes = await import("../app/api/superadmin/licenses/[id]/notes/route");
    const users = await import("../app/api/superadmin/licenses/[id]/users/route");
    const oneUser = await import("../app/api/superadmin/licenses/[id]/users/[userId]/route");
    as(owner, "support");
    expect((await notes.POST(req({ body: "Called the owner" }), params({ id: clinic.id }))).status).toBe(201);
    expect((await json(await notes.GET(req(), params({ id: clinic.id })))).body[0]).toMatchObject({ body: "Called the owner", by: "Main Owner" });
    const list = await json(await users.GET(req(), params({ id: clinic.id })));
    expect(list.body.map((u: any) => u.username)).toEqual([`ca${stamp}`]);
    // A forced change left over from before is cleared: the new password works as given
    await db.rawPrisma.user.update({ where: { id: clinicAdmin.id }, data: { mustChangePassword: true } });
    expect((await oneUser.PATCH(req({ action: "reset-password", password: "Temporary2026" }, "PATCH"), params({ id: clinic.id, userId: clinicAdmin.id }))).status).toBe(200);
    const reset = await db.rawPrisma.user.findUniqueOrThrow({ where: { id: clinicAdmin.id } });
    expect(reset.mustChangePassword).toBe(false);
    expect(await (await import("bcryptjs")).compare("Temporary2026", reset.password)).toBe(true);
    expect(reset.sessionsValidAfter).not.toBeNull();
    // Without signing them out elsewhere
    const before = reset.sessionsValidAfter!.getTime();
    await oneUser.PATCH(req({ action: "reset-password", password: "Another2026x", signOut: false }, "PATCH"), params({ id: clinic.id, userId: clinicAdmin.id }));
    expect((await db.rawPrisma.user.findUniqueOrThrow({ where: { id: clinicAdmin.id } })).sessionsValidAfter!.getTime()).toBe(before);
    // Weak passwords are refused
    expect((await oneUser.PATCH(req({ action: "reset-password", password: "123" }, "PATCH"), params({ id: clinic.id, userId: clinicAdmin.id }))).status).toBe(400);
    expect((await oneUser.PATCH(req({ action: "turn-off" }, "PATCH"), params({ id: clinic.id, userId: clinicAdmin.id }))).status).toBe(200);
    expect((await db.rawPrisma.user.findUniqueOrThrow({ where: { id: clinicAdmin.id } })).status).toBe("inactive");
    await oneUser.PATCH(req({ action: "turn-on" }, "PATCH"), params({ id: clinic.id, userId: clinicAdmin.id }));
    // A login of another clinic can't be reached through this one
    const other = await db.rawPrisma.license.create({ data: { clinicName: `Elsewhere ${stamp}` } });
    expect((await oneUser.PATCH(req({ action: "turn-off" }, "PATCH"), params({ id: other.id, userId: clinicAdmin.id }))).status).toBe(404);
    expect(await db.rawPrisma.platformAuditLog.count({ where: { licenseId: clinic.id, action: { startsWith: "reset-password" } } })).toBe(2);
  });

  it("announcements reach all clinics or the chosen ones, while showing", async () => {
    const api = await import("../app/api/superadmin/announcements/route");
    const { activeAnnouncements } = await import("../lib/announcements");
    as(owner);
    const all = await json(await api.POST(req({ title: `For all ${stamp}` })));
    const mine = await json(await api.POST(req({ title: `Just this ${stamp}`, licenseIds: [clinic.id], level: "warning" })));
    await api.POST(req({ title: `Later ${stamp}`, startsAt: new Date(Date.now() + 86400_000).toISOString() }));
    await api.POST(req({ title: `Over ${stamp}`, startsAt: new Date(Date.now() - 2 * 86400_000).toISOString(), endsAt: new Date(Date.now() - 86400_000).toISOString() }));
    const other = await db.rawPrisma.license.create({ data: { clinicName: `Other ${stamp}` } });
    const titles = async (id: number) => (await activeAnnouncements(id)).map((a) => a.title).filter((t) => t.endsWith(String(stamp)));
    expect((await titles(clinic.id)).sort()).toEqual([all.body.title, mine.body.title].sort());
    expect(await titles(other.id)).toEqual([all.body.title]);
    expect((await api.POST(req({ title: "Bad", startsAt: new Date().toISOString(), endsAt: new Date(Date.now() - 1000).toISOString() }))).status).toBe(400);
  });

  it("the dashboard and reports add up", async () => {
    as(owner);
    const overview = await json(await (await import("../app/api/superadmin/overview/route")).GET());
    expect(overview.status).toBe(200);
    expect(overview.body.act.expiring.some((r: any) => r.id === clinic.id)).toBe(true);
    expect(overview.body.act.nearLimits.find((r: any) => r.id === clinic.id)?.near).toEqual(["patients 9/10"]);
    expect(overview.body.system.databaseMb).toBeGreaterThan(0);
    const { monthlyValue } = await import("../lib/platform-metrics");
    // 12000 over a year is 1000 a month
    expect(Math.round(monthlyValue({ price: 12000, startDate: new Date("2026-01-01"), endDate: new Date("2027-01-01") }))).toBe(1000);
    const reports = await json(await (await import("../app/api/superadmin/reports/route")).GET(new NextRequest("http://localhost/api?months=6")));
    expect(reports.status).toBe(200);
    expect(reports.body.months).toHaveLength(6);
    expect(reports.body.renewals.find((r: any) => r.id === clinic.id)).toMatchObject({ value: 12000 });
    expect(reports.body.byPackage.find((p: any) => p.packageName === `Year ${stamp}`)).toMatchObject({ clinics: 1, monthly: 1000 });
    // Support staff see the dashboard without money
    as(owner, "support");
    const noMoney = await json(await (await import("../app/api/superadmin/overview/route")).GET());
    expect(noMoney.body.figures.mrr).toBeUndefined();
    expect((await (await import("../app/api/superadmin/reports/route")).GET(new NextRequest("http://localhost/api"))).status).toBe(403);
  });
});
