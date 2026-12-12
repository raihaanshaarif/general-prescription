/**
 * Registering a patient whose phone number is already in the clinic: who has it, and no second
 * patient with the same name on the same number. Run against a throwaway database only:
 * TEST_DATABASE_URL=postgresql://.../dental_test npm test
 */
import { describe, it, expect, beforeAll, afterAll, jest } from "@jest/globals";
import { NextRequest } from "next/server";

const dbUrl = process.env.TEST_DATABASE_URL;
const run = dbUrl && /scratch|test/.test(dbUrl) ? describe : describe.skip;

let signedIn: Record<string, unknown> | null = null;
jest.mock("../lib/auth", () => ({ auth: async () => (signedIn ? { user: signedIn } : null) }));

run("patients sharing a phone number (database)", () => {
  let db: typeof import("../lib/db");
  let patients: typeof import("../app/api/patients/route");
  let byPhone: typeof import("../app/api/patients/by-phone/route");
  const stamp = Date.now();
  const A: any = {};
  const B: any = {};
  const add = (c: any, body: Record<string, unknown>) =>
    db.withLicense(c.license.id, async () => {
      signedIn = { id: c.admin.id, userType: "admin", licenseId: c.license.id };
      const res = await patients.POST(new NextRequest("http://localhost/api", { method: "POST", body: JSON.stringify(body) }));
      return { status: res.status, body: await res.json() };
    });
  const who = (c: any, phone: string) =>
    db.withLicense(c.license.id, async () => {
      signedIn = { id: c.admin.id, userType: "admin", licenseId: c.license.id };
      return (await (await byPhone.GET(new NextRequest(`http://localhost/api?phone=${encodeURIComponent(phone)}`))).json()).map((p: any) => p.name);
    });

  beforeAll(async () => {
    db = await import("../lib/db");
    patients = await import("../app/api/patients/route");
    byPhone = await import("../app/api/patients/by-phone/route");
    for (const [n, c] of [["A", A], ["B", B]] as const) {
      c.license = await db.rawPrisma.license.create({ data: { clinicName: `Phones ${n} ${stamp}` } });
      c.admin = await db.rawPrisma.user.create({ data: { licenseId: c.license.id, username: `ph${n}${stamp}`, password: "x", firstName: "P", lastName: n, userType: "admin" } });
    }
  });
  afterAll(async () => {
    await db.rawPrisma.$disconnect();
  });

  it("a family shares a number: each new name is added, and the form is told who already has it", async () => {
    expect((await add(A, { name: "Rahim Uddin", phone: "01711-223344", gender: "Male", age: 40 })).status).toBe(201);
    expect((await add(A, { name: "Fatima Begum", phone: "+880 1711 223344" })).status).toBe(201);
    // However the number is typed
    for (const typed of ["01711223344", "+8801711223344", "8801711223344", "01711 223344"]) expect([typed, await who(A, typed)]).toEqual([typed, ["Rahim Uddin", "Fatima Begum"]]);
    expect(await who(A, "01711223345")).toEqual([]);
    expect(await who(A, "0171")).toEqual([]);
  });

  it("the same name on the same number is refused, whatever the capitals, spaces or dots", async () => {
    for (const name of ["Rahim Uddin", "rahim  uddin", "RAHIM UDDIN ", "Rahim.Uddin"]) {
      const r = await add(A, { name, phone: "8801711223344" });
      expect([name, r.status]).toEqual([name, 409]);
      expect(r.body.error).toMatch(/Rahim Uddin \(PIDN-1\) is already registered with this phone number/);
    }
    expect(await db.rawPrisma.patient.count({ where: { licenseId: A.license.id } })).toBe(2);
    // The same name with another number, or with no number, is a different person
    expect((await add(A, { name: "Rahim Uddin", phone: "01999000111" })).status).toBe(201);
    expect((await add(A, { name: "Rahim Uddin" })).status).toBe(201);
    expect((await add(A, { name: "Rahim Uddin", phone: "" })).status).toBe(201);
  });

  it("editing: a patient can't be renamed or renumbered into a copy of another, but other edits go through", async () => {
    const one = await import("../app/api/patients/[id]/route");
    const mine = await db.rawPrisma.patient.findMany({ where: { licenseId: A.license.id }, orderBy: { id: "asc" } });
    const rahim = mine.find((p) => p.name === "Rahim Uddin" && p.patientNo === 1)!;
    const other = mine.find((p) => p.name === "Fatima Begum")!;
    const put = async (id: number, body: Record<string, unknown>) => {
      signedIn = { id: A.admin.id, userType: "admin", licenseId: A.license.id };
      const res = await db.withLicense(A.license.id, () =>
        one.PUT(new NextRequest(`http://localhost/api/patients/${id}`, { method: "PUT", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }), { params: Promise.resolve({ id: String(id) }) })
      );
      return { status: res.status, body: await res.json() };
    };
    // Renaming the family member to Rahim's name on Rahim's number is refused
    const clash = await put(other.id, { name: "rahim uddin", phone: other.phone });
    expect(clash.status).toBe(409);
    expect(clash.body.error).toMatch(/Rahim Uddin \(PIDN-1\) is already registered/);
    // Saving Rahim himself unchanged, or with another field changed, is fine
    expect((await put(rahim.id, { name: rahim.name, phone: rahim.phone, address: "Dhaka" })).status).toBe(200);
    // A new number for him is fine too
    expect((await put(other.id, { name: other.name, phone: "01555000999" })).status).toBe(200);
    await put(other.id, { name: other.name, phone: other.phone });
  });

  it("another clinic's patients are not seen, and don't block", async () => {
    expect(await who(B, "01711223344")).toEqual([]);
    expect((await add(B, { name: "Rahim Uddin", phone: "01711223344" })).status).toBe(201);
  });

  it("a removed patient no longer blocks the name", async () => {
    await db.rawPrisma.patient.updateMany({ where: { licenseId: B.license.id }, data: { deletedAt: new Date() } });
    expect(await who(B, "01711223344")).toEqual([]);
    expect((await add(B, { name: "Rahim Uddin", phone: "01711223344" })).status).toBe(201);
  });
});
