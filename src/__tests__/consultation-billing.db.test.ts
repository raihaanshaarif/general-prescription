/**
 * DB-backed test for consultation bills. Run against a throwaway database only:
 * TEST_DATABASE_URL=postgresql://.../general_prescription_test npm test
 */
import { describe, it, expect, beforeAll, afterAll } from "@jest/globals";

const dbUrl = process.env.TEST_DATABASE_URL;
const run = dbUrl && /scratch|test/.test(dbUrl) ? describe : describe.skip;

run("consultation bills (database)", () => {
  let db: typeof import("../lib/db");
  let billing: typeof import("../lib/investigation-billing");
  const stamp = Date.now();
  let license = 0;
  let apptId: number;
  const inClinic = <T,>(fn: () => Promise<T>) => db.withLicense(license, fn);

  beforeAll(async () => {
    db = await import("../lib/db");
    billing = await import("../lib/investigation-billing");
    license = (await db.rawPrisma.license.create({ data: { clinicName: `Fees ${stamp}` } })).id;
    const doc = await db.rawPrisma.user.create({
      data: {
        licenseId: license, username: `feedoc${stamp}`, password: "x", firstName: "Fee", lastName: "Doc", userType: "doctor", status: "active",
        consultationFee: 800, followUpFee: 500, reportFee: 0,
      },
    });
    apptId = await inClinic(async () => {
      const patient = await db.prisma.patient.create({ data: { name: "P", patientNo: 1, createdBy: doc.id } });
      return (await db.prisma.appointment.create({ data: { patientId: patient.id, doctorId: doc.id, datetime: new Date(), appointmentNo: 1 } })).id;
    });
  });

  afterAll(async () => {
    await db?.rawPrisma.$disconnect();
  });

  const bill = () => inClinic(() => db.prisma.bill.findFirst({ where: { appointmentId: apptId, treatmentType: "consultation" } }));
  const sync = () => inClinic(() => billing.syncConsultationBill(apptId));
  const setAppt = (data: { visitType?: string; status?: "Cancelled" }) => inClinic(() => db.prisma.appointment.update({ where: { id: apptId }, data }));

  it("bills the doctor's fee for the visit type and follows changes", async () => {
    await sync();
    expect(Number((await bill())?.netAmount)).toBe(800);
    expect((await bill())?.billNumber).toMatch(/^CON-/);

    await setAppt({ visitType: "follow_up" });
    await sync();
    expect(Number((await bill())?.netAmount)).toBe(500);

    // A free report visit, or a cancelled one, has no bill
    await setAppt({ visitType: "report" });
    await sync();
    expect(await bill()).toBeNull();
  });

  it("keeps a cancelled visit's bill once money was taken", async () => {
    await setAppt({ visitType: "new" });
    await sync();
    const b = (await bill())!;
    await inClinic(() => db.prisma.bill.update({ where: { id: b.id }, data: { paidAmount: 800, dueAmount: 0 } }));
    await setAppt({ status: "Cancelled" });
    await sync();
    expect((await bill())?.id).toBe(b.id);
  });
});
