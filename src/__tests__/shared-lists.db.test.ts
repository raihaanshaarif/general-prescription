/**
 * Shared lists and each clinic's own additions, through the real list API and database client.
 * Run against a throwaway database only: TEST_DATABASE_URL=postgresql://.../dental_test npm test
 */
import { describe, it, expect, beforeAll, afterAll, jest } from "@jest/globals";
import { NextRequest } from "next/server";

const dbUrl = process.env.TEST_DATABASE_URL;
const run = dbUrl && /scratch|test/.test(dbUrl) ? describe : describe.skip;

// Who is signed in for the next request
let signedIn: Record<string, unknown> | null = null;
jest.mock("../lib/auth", () => ({ auth: async () => (signedIn ? { user: signedIn } : null) }));

run("shared lists (database)", () => {
  let db: typeof import("../lib/db");
  let api: typeof import("../app/api/settings/[entity]/route");
  const stamp = Date.now();
  const people: Record<string, { user: Record<string, unknown>; licenseId: number | null }> = {};

  /** Call the list API as one person, inside their clinic. */
  async function as(who: string, method: "GET" | "POST" | "PATCH" | "DELETE", entity: string, body?: unknown, id?: number) {
    const p = people[who];
    signedIn = p.user;
    const url = `http://localhost/api/settings/${entity}${id === -1 ? "?all=1" : id ? `?id=${id}` : ""}`;
    const req = new NextRequest(url, { method, body: body ? JSON.stringify(body) : undefined, headers: { "Content-Type": "application/json" } });
    const params = { params: Promise.resolve({ entity }) };
    const call = () => api[method](req, params);
    const res = p.licenseId ? await db.withLicense(p.licenseId, call) : await call();
    return { status: res.status, body: await res.json() };
  }
  const names = (rows: { name: string }[]) => rows.map((r) => r.name);

  beforeAll(async () => {
    db = await import("../lib/db");
    api = await import("../app/api/settings/[entity]/route");
    people.superadmin = { user: { id: 0, userType: "superadmin" }, licenseId: null };
    for (const c of ["A", "B"]) {
      const lic = await db.rawPrisma.license.create({ data: { clinicName: `Lists ${c} ${stamp}` } });
      const mk = (name: string, userType: "admin" | "doctor" | "staff", extra: Record<string, unknown> = {}) =>
        db.rawPrisma.user.create({ data: { licenseId: lic.id, username: `${name}${c}${stamp}`, password: "x", firstName: name, lastName: c, userType, ...extra } });
      const admin = await mk("admin", "admin");
      people[`admin${c}`] = { user: { id: admin.id, userType: "admin" }, licenseId: lic.id };
      if (c === "A") {
        const d1 = await mk("doc1", "doctor");
        const d2 = await mk("doc2", "doctor");
        const staff = await mk("staff", "staff", { doctorId: d1.id });
        people.doc1A = { user: { id: d1.id, userType: "doctor" }, licenseId: lic.id };
        people.doc2A = { user: { id: d2.id, userType: "doctor" }, licenseId: lic.id };
        people.staffA = { user: { id: staff.id, userType: "staff", doctorId: d1.id }, licenseId: lic.id };
      }
    }
  });
  afterAll(async () => {
    await db.rawPrisma.$disconnect();
  });

  it("only the super admin changes a shared list; clinics read it", async () => {
    expect((await as("adminA", "POST", "diagnosis", { name: `Caries ${stamp}` })).status).toBe(403);
    const added = await as("superadmin", "POST", "diagnosis", { name: `Caries ${stamp}` });
    expect(added.status).toBe(201);
    const seen = await as("adminB", "GET", "diagnosis");
    const row = seen.body.find((r: { name: string }) => r.name === `Caries ${stamp}`);
    expect(row).toMatchObject({ scope: "shared", canEdit: false });
    expect((await as("adminA", "DELETE", "diagnosis", undefined, added.body.id)).status).toBe(403);
    expect((await as("superadmin", "DELETE", "diagnosis", undefined, added.body.id)).status).toBe(200);
  });

  it("a clinic's own medicines are seen by that clinic only", async () => {
    const shared = await as("superadmin", "POST", "medicines", { name: `Shared med ${stamp}` });
    expect(shared.status).toBe(201);
    const own = await as("adminA", "POST", "medicines", { name: `A's med ${stamp}` });
    expect(own.status).toBe(201);
    expect(own.body).toMatchObject({ scope: "clinic", canEdit: true });

    const a = names((await as("doc1A", "GET", "medicines")).body);
    expect(a).toEqual(expect.arrayContaining([`Shared med ${stamp}`, `A's med ${stamp}`]));
    const b = names((await as("adminB", "GET", "medicines")).body);
    expect(b).toContain(`Shared med ${stamp}`);
    expect(b).not.toContain(`A's med ${stamp}`);
    const sa = names((await as("superadmin", "GET", "medicines")).body);
    expect(sa).toContain(`Shared med ${stamp}`);
    expect(sa).not.toContain(`A's med ${stamp}`);

    expect((await as("adminB", "DELETE", "medicines", undefined, own.body.id)).status).toBe(404);
    expect((await as("superadmin", "DELETE", "medicines", undefined, own.body.id)).status).toBe(404);
    expect((await as("adminA", "DELETE", "medicines", undefined, shared.body.id)).status).toBe(403);
    expect((await as("doc1A", "DELETE", "medicines", undefined, own.body.id)).status).toBe(200);
  });

  it("advice: shared defaults, the clinic's own, and each doctor's own", async () => {
    await as("superadmin", "POST", "suggestions", { name: `Default ${stamp}`, type: "general" });
    await as("adminA", "POST", "suggestions", { name: `Clinic A ${stamp}`, type: "dietary" });
    const mine = await as("doc1A", "POST", "suggestions", { name: `Doc1 ${stamp}`, type: "follow_up" });
    expect(mine.body).toMatchObject({ scope: "mine", canEdit: true });
    await as("doc2A", "POST", "suggestions", { name: `Doc2 ${stamp}`, type: "follow_up" });

    const forDoc1 = names((await as("doc1A", "GET", "suggestions")).body);
    expect(forDoc1).toEqual(expect.arrayContaining([`Default ${stamp}`, `Clinic A ${stamp}`, `Doc1 ${stamp}`]));
    expect(forDoc1).not.toContain(`Doc2 ${stamp}`);
    const forStaff = names((await as("staffA", "GET", "suggestions")).body);
    expect(forStaff).toContain(`Doc1 ${stamp}`);
    expect(forStaff).not.toContain(`Doc2 ${stamp}`);
    const forAdmin = names((await as("adminA", "GET", "suggestions")).body);
    expect(forAdmin).toEqual(expect.arrayContaining([`Clinic A ${stamp}`, `Doc1 ${stamp}`, `Doc2 ${stamp}`]));
    const forB = names((await as("adminB", "GET", "suggestions")).body);
    expect(forB).toContain(`Default ${stamp}`);
    expect(forB.filter((n: string) => n.includes(`${stamp}`) && n !== `Default ${stamp}`)).toEqual([]);

    expect((await as("doc2A", "DELETE", "suggestions", undefined, mine.body.id)).status).toBe(404);
    expect((await as("staffA", "POST", "suggestions", { name: `Staff ${stamp}`, type: "dietary" })).status).toBe(403);
    expect((await as("doc1A", "DELETE", "suggestions", undefined, mine.body.id)).status).toBe(200);
  });

  it("only the super admin can empty a shared list, and only the lists made for it", async () => {
    expect((await as("adminA", "DELETE", "chief-complaints", undefined, -1)).status).toBe(403);
    expect((await as("doc1A", "DELETE", "suggestions", undefined, -1)).status).toBe(403);
    expect((await as("superadmin", "DELETE", "inventory-categories", undefined, -1)).status).toBe(400);
  });

  it("each clinic sets its own investigation prices", async () => {
    const test = await as("superadmin", "POST", "investigations", { name: `ECG ${stamp}` });
    expect(test.status).toBe(201);
    const id = test.body.id;
    expect((await as("adminA", "PATCH", "investigations", { id, inChamber: true, price: 250 })).status).toBe(200);
    expect((await as("adminB", "PATCH", "investigations", { id, inChamber: true, price: 400 })).status).toBe(200);
    expect((await as("doc1A", "PATCH", "investigations", { id, price: 275 })).status).toBe(200);

    const inA = (await as("adminA", "GET", "investigations")).body.find((r: { id: number }) => r.id === id);
    const inB = (await as("adminB", "GET", "investigations")).body.find((r: { id: number }) => r.id === id);
    expect(inA).toMatchObject({ inChamber: true, price: 275 });
    expect(inB).toMatchObject({ inChamber: true, price: 400 });

    expect((await as("superadmin", "PATCH", "investigations", { id, price: 1 })).status).toBe(403);
    // Deleting a shared investigation takes every clinic's price for it with it
    expect((await as("superadmin", "DELETE", "investigations", undefined, id)).status).toBe(200);
    expect(await db.rawPrisma.investigationPrice.count({ where: { investigationId: id } })).toBe(0);
  });

  it("the database client won't read clinic rows through a shared table", async () => {
    const lic = people.adminA.licenseId!;
    await expect(db.withLicense(lic, () => db.prisma.investigation.findMany({ include: { prices: true } }))).rejects.toThrow(/would mix clinics/);
    await expect(db.withLicense(lic, () => db.prisma.license.findMany({ include: { patients: true } }))).rejects.toThrow(/would mix clinics/);
  });

  it("with no clinic: shared medicines readable, writes refused", async () => {
    const rows = await db.prisma.medicine.findMany();
    expect(rows.every((r) => r.licenseId === null)).toBe(true);
    await expect(db.prisma.medicine.create({ data: { name: "x" } })).rejects.toThrow(/No clinic/);
  });

  it("a doctor's advice can't be filed under another clinic", async () => {
    const doc1 = people.doc1A.user.id as number;
    const err = await db.rawPrisma.suggestion
      .create({ data: { name: "x", type: "dietary", licenseId: people.adminB.licenseId!, doctorId: doc1 } })
      .catch((e: any) => e?.meta?.driverAdapterError?.cause?.originalMessage ?? String(e?.message));
    expect(String(err)).toMatch(/belongs to another clinic/);
  });
});
