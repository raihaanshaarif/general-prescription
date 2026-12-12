/**
 * Support access: a super admin inside a clinic, view only or with changes, hidden from the clinic
 * and recorded only in the platform audit log. Run against a throwaway database only:
 * TEST_DATABASE_URL=postgresql://.../dental_test npm test
 */
import { describe, it, expect, beforeAll, afterAll, jest } from "@jest/globals";
import { NextRequest } from "next/server";

const dbUrl = process.env.TEST_DATABASE_URL;
const run = dbUrl && /scratch|test/.test(dbUrl) ? describe : describe.skip;

// The session of "this request": a fresh headers object per request, so the client re-reads it
let signedIn: Record<string, unknown> | null = null;
let requestKey = {};
jest.mock("../lib/auth", () => ({ auth: async () => (signedIn ? { user: signedIn } : null) }));
jest.mock("next/headers", () => ({ headers: async () => requestKey }));
const newRequest = (user: Record<string, unknown> | null) => {
  signedIn = user;
  requestKey = {};
};

run("support access (database)", () => {
  let db: typeof import("../lib/db");
  let support: typeof import("../lib/support");
  let supportApi: typeof import("../app/api/superadmin/support/route");
  let oneSupport: typeof import("../app/api/superadmin/support/[id]/route");
  let access: typeof import("../lib/access");
  const stamp = Date.now();
  let superAdmin: any;
  let otherSuper: any;
  let clinic: any;
  let owner: any;
  let sessionId = 0;
  const req = (body?: unknown, method = body === undefined ? "GET" : "POST") =>
    new NextRequest("http://localhost/api", { method, body: body === undefined ? undefined : JSON.stringify(body), headers: { "Content-Type": "application/json" } });
  const params = (id: number) => ({ params: Promise.resolve({ id: String(id) }) });
  const json = async (res: Response) => ({ status: res.status, body: await res.json() });
  const asSupportUser = async (canWrite: boolean) => {
    const s = await support.activeSupport(sessionId, superAdmin.id);
    expect(s).not.toBeNull();
    const user = support.asSupport({ id: superAdmin.id, userType: "superadmin", licenseId: null }, { userType: "superadmin", id: superAdmin.id, support: { ...s!, canWrite } });
    newRequest(user);
    return user;
  };

  beforeAll(async () => {
    db = await import("../lib/db");
    support = await import("../lib/support");
    supportApi = await import("../app/api/superadmin/support/route");
    oneSupport = await import("../app/api/superadmin/support/[id]/route");
    access = await import("../lib/access");
    superAdmin = await db.rawPrisma.user.create({ data: { username: `sa${stamp}`, password: "x", firstName: "Root", lastName: "Admin", userType: "superadmin", licenseId: null } });
    otherSuper = await db.rawPrisma.user.create({ data: { username: `sb${stamp}`, password: "x", firstName: "Other", lastName: "Admin", userType: "superadmin", licenseId: null } });
    clinic = await db.rawPrisma.license.create({ data: { clinicName: `Support clinic ${stamp}` } });
    owner = await db.rawPrisma.user.create({ data: { licenseId: clinic.id, username: `own${stamp}`, password: "x", firstName: "O", lastName: "W", userType: "admin" } });
    await db.withLicense(clinic.id, () => db.prisma.patient.create({ data: { patientNo: 1, name: "Support patient", createdBy: owner.id } }));
  });
  afterAll(async () => {
    await db.rawPrisma.$disconnect();
  });

  it("only a super admin opens a clinic; changes need a reason", async () => {
    newRequest({ id: owner.id, userType: "admin", licenseId: clinic.id });
    expect((await supportApi.POST(req({ licenseId: clinic.id }))).status).toBe(403);
    newRequest({ id: superAdmin.id, userType: "superadmin", licenseId: null });
    expect((await supportApi.POST(req({ licenseId: clinic.id, canWrite: true }))).status).toBe(400);
    const opened = await json(await supportApi.POST(req({ licenseId: clinic.id })));
    expect(opened.status).toBe(201);
    sessionId = opened.body.id;
    const s = await db.rawPrisma.supportSession.findUniqueOrThrow({ where: { id: sessionId } });
    expect(s.canWrite).toBe(false);
    expect(s.endsAt.getTime() - Date.now()).toBeGreaterThan(29 * 60_000);
  });

  it("a session is only good for the super admin who opened it, while open", async () => {
    expect(await support.activeSupport(sessionId, otherSuper.id)).toBeNull();
    const mine = await support.activeSupport(sessionId, superAdmin.id);
    expect(mine).toMatchObject({ licenseId: clinic.id, clinicName: `Support clinic ${stamp}`, canWrite: false });
    // Another super admin can't change or end it
    newRequest({ id: otherSuper.id, userType: "superadmin", licenseId: null });
    expect((await oneSupport.PATCH(req({ action: "end" }, "PATCH"), params(sessionId))).status).toBe(404);
  });

  it("inside, the app sees the clinic's hidden Support admin, which no list or count shows", async () => {
    const user = await asSupportUser(false);
    expect(user).toMatchObject({ userType: "admin", licenseId: clinic.id, firstName: "Support" });
    expect((user as any).support).toMatchObject({ realUserId: superAdmin.id, canWrite: false });
    const supportLogin = await db.rawPrisma.user.findFirstOrThrow({ where: { licenseId: clinic.id, isSupport: true } });
    expect(user.id).toBe(supportLogin.id);
    // The clinic's own user list and count, as its owner sees them
    newRequest({ id: owner.id, userType: "admin", licenseId: clinic.id });
    expect((await db.prisma.user.findMany({ select: { id: true } })).map((u) => u.id)).toEqual([owner.id]);
    expect(await db.prisma.user.count()).toBe(1);
  });

  it("view only: reading works, every change is refused, and nothing reaches the clinic's audit log", async () => {
    const user = await asSupportUser(false);
    expect(await db.prisma.patient.count()).toBe(1);
    await expect(db.prisma.patient.updateMany({ data: { name: "Changed" } })).rejects.toThrow(/read-only/);
    await expect(db.prisma.chamber.create({ data: { name: "Nope" } })).rejects.toThrow(/read-only/);
    const before = await db.rawPrisma.auditLog.count({ where: { licenseId: clinic.id } });
    await access.audit({ user: user as any, action: "view /dashboard/patients", patientId: null });
    expect(await db.rawPrisma.auditLog.count({ where: { licenseId: clinic.id } })).toBe(before);
    const line = await db.rawPrisma.platformAuditLog.findFirstOrThrow({ where: { sessionId }, orderBy: { id: "desc" } });
    expect(line).toMatchObject({ superAdminId: superAdmin.id, licenseId: clinic.id, action: "view /dashboard/patients" });
  });

  it("changes allowed (with a reason): changes go through and each is logged for the platform only", async () => {
    newRequest({ id: superAdmin.id, userType: "superadmin", licenseId: null });
    expect((await oneSupport.PATCH(req({ action: "allow-changes", reason: "" }, "PATCH"), params(sessionId))).status).toBe(400);
    expect((await oneSupport.PATCH(req({ action: "allow-changes", reason: "Fix a wrong bill" }, "PATCH"), params(sessionId))).status).toBe(200);
    await asSupportUser(true);
    const chamber = await db.prisma.chamber.create({ data: { name: "Fixed by support" } });
    expect(chamber.licenseId).toBe(clinic.id);
    const actions = (await db.rawPrisma.platformAuditLog.findMany({ where: { sessionId }, orderBy: { id: "asc" } })).map((l) => l.action);
    expect(actions).toEqual(expect.arrayContaining(["support opened, view only", "changes allowed", "create Chamber"]));
    expect(await db.rawPrisma.auditLog.count({ where: { licenseId: clinic.id, userId: { not: owner.id } } })).toBe(0);
  });

  it("ending the session (or running out of time) ends access", async () => {
    newRequest({ id: superAdmin.id, userType: "superadmin", licenseId: null });
    expect((await oneSupport.PATCH(req({ action: "end" }, "PATCH"), params(sessionId))).status).toBe(200);
    expect(await support.activeSupport(sessionId, superAdmin.id)).toBeNull();
    const old = await db.rawPrisma.supportSession.create({ data: { superAdminId: superAdmin.id, licenseId: clinic.id, endsAt: new Date(Date.now() - 1000) } });
    expect(await support.activeSupport(old.id, superAdmin.id)).toBeNull();
    // The log lists it, for super admins only
    const log = await json(await supportApi.GET(req()));
    expect(log.body.sessions.find((s: any) => s.id === sessionId)).toMatchObject({ clinicName: `Support clinic ${stamp}`, superAdmin: "Root Admin", canWrite: true });
    newRequest({ id: owner.id, userType: "admin", licenseId: clinic.id });
    expect((await supportApi.GET(req())).status).toBe(403);
  });
});
