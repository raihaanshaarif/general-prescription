/**
 * A clinic's data export, and per-clinic appointment numbers, through the real routes and client.
 * Run against a throwaway database only: TEST_DATABASE_URL=postgresql://.../dental_test npm test
 */
import { describe, it, expect, beforeAll, afterAll, jest } from "@jest/globals";
import { NextRequest } from "next/server";

const dbUrl = process.env.TEST_DATABASE_URL;
const run = dbUrl && /scratch|test/.test(dbUrl) ? describe : describe.skip;

// Who is signed in for the next request
let signedIn: Record<string, unknown> | null = null;
jest.mock("../lib/auth", () => ({ auth: async () => (signedIn ? { user: signedIn } : null) }));

run("clinic export and appointment numbers (database)", () => {
  let db: typeof import("../lib/db");
  let numbers: typeof import("../lib/patient-number");
  let exportRoute: typeof import("../app/api/export/route");
  let superExport: typeof import("../app/api/superadmin/licenses/[id]/export/route");
  let EXPORT_TABLES: typeof import("../lib/clinic-export").EXPORT_TABLES;
  const stamp = Date.now();
  const C: Record<string, any> = { A: {}, B: {} };

  const book = (c: any, patientId: number) =>
    db.withLicense(c.license.id, () =>
      db.prisma.$transaction(async (tx) => {
        const appointmentNo = await numbers.nextAppointmentNo(tx, c.license.id);
        return tx.appointment.create({ data: { appointmentNo, patientId, doctorId: c.admin.id, datetime: new Date() } });
      })
    );

  beforeAll(async () => {
    db = await import("../lib/db");
    numbers = await import("../lib/patient-number");
    exportRoute = await import("../app/api/export/route");
    superExport = await import("../app/api/superadmin/licenses/[id]/export/route");
    ({ EXPORT_TABLES } = await import("../lib/clinic-export"));
    for (const name of ["A", "B"]) {
      const c = C[name];
      c.license = await db.rawPrisma.license.create({ data: { clinicName: `Export ${name} ${stamp}` } });
      c.admin = await db.rawPrisma.user.create({
        data: { licenseId: c.license.id, username: `exp${name}${stamp}`, password: "secret-hash", firstName: name, lastName: "Admin", userType: "admin" },
      });
      c.patient = await db.withLicense(c.license.id, () =>
        db.prisma.patient.create({ data: { patientNo: 1, name: `Patient ${name} ${stamp}`, createdBy: c.admin.id } })
      );
      await db.withLicense(c.license.id, () => db.prisma.medicine.create({ data: { name: `Private med ${name} ${stamp}` } }));
    }
    const appt = await book(C.A, C.A.patient.id);
    await db.withLicense(C.A.license.id, () =>
      db.prisma.prescriptionShare.create({ data: { token: `tokenhash${stamp}`, appointmentId: appt.id, expiresAt: new Date(Date.now() + 86400000) } })
    );
  });
  afterAll(async () => {
    await db.rawPrisma.$disconnect();
  });

  it("numbers appointments from 1 in each clinic, without clashes under load", async () => {
    const many = await Promise.all([1, 2, 3, 4, 5].map(() => book(C.B, C.B.patient.id)));
    expect(many.map((a) => a.appointmentNo).sort()).toEqual([1, 2, 3, 4, 5]);
    expect((await book(C.A, C.A.patient.id)).appointmentNo).toBe(2);
  });

  it("a clinic admin downloads their own clinic's data, complete and without secrets", async () => {
    signedIn = { id: C.A.admin.id, userType: "admin", licenseId: C.A.license.id };
    const res = await db.withLicense(C.A.license.id, () => exportRoute.GET());
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Disposition")).toMatch(/attachment; filename="clinic-\d+-export-a-/);
    const text = await res.text();
    const file = JSON.parse(text);
    expect(file).toMatchObject({ format: "dental-clinic-export", version: 1, clinic: { id: C.A.license.id } });
    expect(Object.keys(file.tables)).toEqual(EXPORT_TABLES.map((t) => t.key));
    for (const [key, rows] of Object.entries(file.tables) as [string, any[]][]) {
      for (const row of rows) expect([key, row.licenseId]).toEqual([key, C.A.license.id]);
    }
    expect(file.tables.patients.map((p: any) => p.name)).toEqual([`Patient A ${stamp}`]);
    expect(file.tables.appointments).toHaveLength(2);
    expect(file.tables.medicines.map((m: any) => m.name)).toEqual([`Private med A ${stamp}`]);
    expect(file.tables.users[0].username).toBe(`expA${stamp}`);
    // Secrets never leave
    expect(text).not.toContain("secret-hash");
    expect(text).not.toContain(`tokenhash${stamp}`);
    expect(file.tables.users[0]).not.toHaveProperty("password");
    expect(file.tables.prescriptionShares[0]).not.toHaveProperty("token");
    // ... and nothing of clinic B
    expect(text).not.toContain(`Patient B ${stamp}`);
    expect(text).not.toContain(`Private med B ${stamp}`);
    // The download is recorded
    const logged = await db.rawPrisma.auditLog.count({ where: { licenseId: C.A.license.id, action: "export clinic data" } });
    expect(logged).toBe(1);
  });

  it("only a clinic admin may download it", async () => {
    signedIn = { id: 1, userType: "doctor", licenseId: C.A.license.id };
    expect((await exportRoute.GET()).status).toBe(403);
    signedIn = { id: 0, userType: "superadmin", licenseId: null };
    expect((await exportRoute.GET()).status).toBe(403);
    signedIn = null;
    expect((await exportRoute.GET()).status).toBe(401);
  });

  it("the super admin downloads any clinic's data", async () => {
    signedIn = { id: 0, userType: "superadmin", licenseId: null };
    const req = new NextRequest("http://localhost/api");
    const res = await superExport.GET(req, { params: Promise.resolve({ id: String(C.B.license.id) }) });
    expect(res.status).toBe(200);
    const file = JSON.parse(await res.text());
    expect(file.tables.patients.map((p: any) => p.name)).toEqual([`Patient B ${stamp}`]);
    expect(file.tables.appointments).toHaveLength(5);
    signedIn = { id: C.A.admin.id, userType: "admin", licenseId: C.A.license.id };
    expect((await superExport.GET(req, { params: Promise.resolve({ id: String(C.B.license.id) }) })).status).toBe(403);
  });
});
