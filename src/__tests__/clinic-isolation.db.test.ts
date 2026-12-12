/**
 * Each clinic (license) sees and changes only its own data. Runs the real database client.
 * Run against a throwaway database only: TEST_DATABASE_URL=postgresql://.../dental_test npm test
 */
import { describe, it, expect, beforeAll, afterAll } from "@jest/globals";

const dbUrl = process.env.TEST_DATABASE_URL;
const run = dbUrl && /scratch|test/.test(dbUrl) ? describe : describe.skip;

/** The database's own reason for a refused write (Prisma keeps it in meta for P2003). */
async function refusal(work: () => Promise<unknown>): Promise<string> {
  try {
    await work();
  } catch (e: any) {
    return e?.meta?.driverAdapterError?.cause?.originalMessage ?? String(e?.message ?? e);
  }
  return "not refused";
}

run("clinic isolation (database)", () => {
  let db: typeof import("../lib/db");
  let nextPatientNo: typeof import("../lib/patient-number").nextPatientNo;
  const stamp = Date.now();
  const A: any = {};
  const B: any = {};

  const register = (clinic: any, name: string) =>
    db.withLicense(clinic.license.id, () =>
      db.prisma.$transaction(async (tx) => {
        const licenseId = await db.currentLicenseId();
        const p = await tx.patient.create({ data: { licenseId, patientNo: await nextPatientNo(tx, licenseId), name, createdBy: clinic.admin.id } });
        await tx.patientLedger.create({ data: { licenseId, patientId: p.id } });
        return p;
      })
    );

  beforeAll(async () => {
    db = await import("../lib/db");
    ({ nextPatientNo } = await import("../lib/patient-number"));
    for (const [c, name] of [[A, "A"], [B, "B"]] as const) {
      c.license = await db.rawPrisma.license.create({ data: { clinicName: `Clinic ${name} ${stamp}`, maxChambers: 2 } });
      c.admin = await db.rawPrisma.user.create({
        data: { licenseId: c.license.id, username: `iso${name}${stamp}`, password: "x", firstName: name, lastName: "Admin", userType: "admin" },
      });
      c.chamber = await db.withLicense(c.license.id, () => db.prisma.chamber.create({ data: { name: `Main ${name}`, isDefault: true } }));
      c.patient = await register(c, `Patient ${name}`);
    }
  });

  afterAll(async () => {
    await db.rawPrisma.$disconnect();
  });

  it("numbers patients from 1 in each clinic, without clashes under load", async () => {
    expect(A.patient.patientNo).toBe(1);
    expect(B.patient.patientNo).toBe(1);
    const many = await Promise.all([1, 2, 3, 4].map((i) => register(B, `Parallel ${i}`)));
    expect(many.map((p) => p.patientNo).sort()).toEqual([2, 3, 4, 5]);
  });

  it("reads only the clinic's own rows", async () => {
    await db.withLicense(A.license.id, async () => {
      expect(await db.prisma.patient.findUnique({ where: { id: B.patient.id } })).toBeNull();
      expect(await db.prisma.patient.findFirst({ where: { name: B.patient.name } })).toBeNull();
      expect((await db.prisma.patient.findMany()).every((p) => p.licenseId === A.license.id)).toBe(true);
      expect((await db.prisma.user.findMany()).every((u) => u.licenseId === A.license.id)).toBe(true);
      expect(await db.prisma.chamber.findFirst({ where: { isDefault: true } })).toMatchObject({ id: A.chamber.id });
    });
  });

  it("can't change or delete another clinic's rows", async () => {
    await db.withLicense(A.license.id, async () => {
      expect(await refusal(() => db.prisma.patient.update({ where: { id: B.patient.id }, data: { name: "X" } }))).toMatch(/No record was found/);
      expect((await db.prisma.patient.updateMany({ where: { id: B.patient.id }, data: { name: "X" } })).count).toBe(0);
      expect((await db.prisma.patient.deleteMany({ where: { id: B.patient.id } })).count).toBe(0);
    });
    expect((await db.rawPrisma.patient.findUniqueOrThrow({ where: { id: B.patient.id } })).name).toBe(B.patient.name);
  });

  it("refuses links to another clinic's records, even inside a transaction", async () => {
    await db.withLicense(A.license.id, async () => {
      expect(await refusal(() => db.prisma.appointment.create({ data: { appointmentNo: 900001, patientId: B.patient.id, doctorId: A.admin.id, datetime: new Date() } })))
        .toMatch(/belongs to another clinic/);
      expect(await refusal(() => db.prisma.doctorChamber.create({ data: { doctorId: A.admin.id, chamberId: B.chamber.id } })))
        .toMatch(/belongs to another clinic/);
      const own = await db.prisma.appointment.create({ data: { appointmentNo: 900002, patientId: A.patient.id, doctorId: A.admin.id, chamberId: A.chamber.id, datetime: new Date() } });
      expect(own.licenseId).toBe(A.license.id);
    });
  });

  it("stamps new rows with the clinic and never moves a row to another clinic", async () => {
    await db.withLicense(A.license.id, async () => {
      const row = await db.prisma.inventoryCategory.create({ data: { name: `Cat ${stamp}`, licenseId: B.license.id } as any });
      expect(row.licenseId).toBe(A.license.id);
      await db.prisma.inventoryCategory.update({ where: { id: row.id }, data: { licenseId: B.license.id } as any });
      expect((await db.rawPrisma.inventoryCategory.findUniqueOrThrow({ where: { id: row.id } })).licenseId).toBe(A.license.id);
    });
  });

  it("refuses work with no clinic, but shared lists stay readable", async () => {
    expect(await refusal(() => db.prisma.patient.findMany())).toMatch(/No clinic/);
    await expect(db.prisma.medicine.count()).resolves.toBeGreaterThanOrEqual(0);
  });

  it("refuses rows written without a clinic at the database", async () => {
    expect(await refusal(() => db.rawPrisma.chamber.create({ data: { name: "No clinic" } }))).toMatch(/license_id is required/);
  });
});
