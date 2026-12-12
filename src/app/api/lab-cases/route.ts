import { NextRequest, NextResponse } from "next/server";
import { currentLicenseId, prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { canAccessPatient, denyUnlessClinical, DOCTOR_WHERE } from "@/lib/access";
import { getActiveChamberId } from "@/lib/active-chamber";
import { roundCurrency } from "@/lib/ledger-calculations";
import { dayOrNull, labCaseCreateSchema, toDay } from "@/lib/lab-cases";
import { nextLabCaseNo } from "@/lib/patient-number";
import { recordPayment, settleVendor } from "@/lib/lab-accounts";

/**
 * POST /api/lab-cases: record work sent to a lab, optionally with money paid to the lab now.
 * Doctors and admins only, like other clinical records.
 */
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const user = session.user as any;
  const denied = denyUnlessClinical(user, "send work to a lab");
  if (denied) return denied;

  const parsed = labCaseCreateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid lab case" }, { status: 400 });
  const data = parsed.data;
  if (!(await canAccessPatient(user, data.patientId))) return NextResponse.json({ error: "Patient not found" }, { status: 404 });
  const doctor = await prisma.user.findFirst({ where: { AND: [{ id: data.doctorId }, DOCTOR_WHERE] }, select: { id: true } });
  if (!doctor) return NextResponse.json({ error: "Pick the doctor" }, { status: 400 });
  if (data.appointmentId) {
    const appt = await prisma.appointment.findUnique({ where: { id: data.appointmentId }, select: { patientId: true } });
    if (appt?.patientId !== data.patientId) return NextResponse.json({ error: "That visit is not this patient's" }, { status: 400 });
  }
  if (data.dueDate && data.dueDate < data.sentDate) return NextResponse.json({ error: "The due date is before the day it was sent" }, { status: 400 });

  const vendor = await prisma.labVendor.findUnique({ where: { id: data.vendorId }, select: { isActive: true } });
  if (!vendor?.isActive) return NextResponse.json({ error: "Pick the lab" }, { status: 400 });
  const paying = data.payNow && data.payNow.amount > 0 ? data.payNow : null;

  const chamberId = await getActiveChamberId();
  const licenseId = await currentLicenseId();
  const createdBy = Number(user.id) || null;
  const labCase = await prisma.$transaction(async (tx) => {
    const cost = roundCurrency(data.cost);
    const created = await tx.labCase.create({
      data: {
        caseNo: await nextLabCaseNo(tx, licenseId),
        patientId: data.patientId,
        doctorId: data.doctorId,
        appointmentId: data.appointmentId ?? null,
        chamberId,
        vendorId: data.vendorId,
        work: data.work,
        teeth: data.teeth,
        shade: data.shade || null,
        instructions: data.instructions || null,
        cost,
        payable: cost,
        sentDate: toDay(data.sentDate),
        dueDate: dayOrNull(data.dueDate),
        createdBy,
      },
    });
    await tx.labCaseEvent.create({ data: { caseId: created.id, action: "sent", createdBy } });
    if (paying) {
      await recordPayment(tx, {
        vendorId: data.vendorId,
        chamberId,
        date: toDay(data.sentDate),
        amount: paying.amount,
        method: paying.method,
        reference: paying.reference,
        createdBy,
        caseIds: [created.id],
      });
    } else {
      // Credit with the lab (paid ahead) pays the new work straight away
      await settleVendor(tx, data.vendorId, [], createdBy);
    }
    return tx.labCase.findUniqueOrThrow({ where: { id: created.id } });
  });
  return NextResponse.json(labCase, { status: 201 });
}
