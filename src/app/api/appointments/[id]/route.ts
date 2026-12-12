import { clinicDay, findBookingConflicts, nextSerial } from "@/lib/appointment-serial";
import { isVisitType } from "@/lib/visit-type";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { syncConsultationBill, syncVisitBill } from "@/lib/investigation-billing";
import { denyPatientAccess } from "@/lib/access";

export async function GET(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const denied = await denyPatientAccess(req, session.user as any, { appointmentId: parseInt(params.id) });
  if (denied) return denied;

  const appointment = await prisma.appointment.findUnique({
    where: { id: parseInt(params.id) },
    include: {
      patient: true,
      doctor: { select: { id: true, firstName: true, lastName: true, designation: true } },
      prescription: true,
    },
  });

  if (!appointment) {
    return NextResponse.json(
      { error: "Appointment not found" },
      { status: 404 }
    );
  }

  return NextResponse.json(appointment);
}

export async function PUT(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const denied = await denyPatientAccess(req, session.user as any, { appointmentId: parseInt(params.id) });
  if (denied) return denied;

  const user = session.user as any;
  const body = await req.json();
  const id = parseInt(params.id);

  // Log status change
  if (body.status) {
    const current = await prisma.appointment.findUnique({ where: { id } });
    if (current && current.status !== body.status) {
      await prisma.appointmentLog.create({
        data: {
          appointmentId: id,
          action: "status_change",
          oldValue: current.status,
          newValue: body.status,
          userId: user.id,
        },
      });
    }
  }

  // Moving to another day or chamber: warn about a double booking, then give it the next serial there
  let serial: number | undefined;
  let newDatetime: Date | undefined;
  if (body.datetime || body.chamberId !== undefined) {
    const current = await prisma.appointment.findUnique({ where: { id } });
    if (!current) return NextResponse.json({ error: "Appointment not found" }, { status: 404 });
    newDatetime = body.datetime ? new Date(body.datetime) : current.datetime;
    if (isNaN(newDatetime.getTime())) return NextResponse.json({ error: "Pick a valid date and time" }, { status: 400 });
    const newChamberId = body.chamberId !== undefined ? (body.chamberId ? parseInt(body.chamberId) : null) : current.chamberId;
    if (body.datetime && body.force !== true) {
      const conflicts = await findBookingConflicts({ patientId: current.patientId, doctorId: current.doctorId, datetime: newDatetime, excludeId: id });
      if (conflicts.length > 0) {
        return NextResponse.json({ error: "Possible double booking", conflicts, needsConfirm: true }, { status: 409 });
      }
    }
    if (clinicDay(newDatetime).day !== clinicDay(current.datetime).day || newChamberId !== current.chamberId) {
      serial = await prisma.$transaction((tx) => nextSerial(tx, current.doctorId, newChamberId, newDatetime!, id));
    }
  }

  const appointment = await prisma.appointment.update({
    where: { id },
    data: {
      ...(body.status && { status: body.status }),
      ...(newDatetime && body.datetime && { datetime: newDatetime }),
      ...(serial !== undefined && { serial }),
      ...(body.department && { department: body.department }),
      ...(body.notes !== undefined && { notes: body.notes }),
      ...(isVisitType(body.visitType) && { visitType: body.visitType }),
      ...(body.chamberId !== undefined && {
        chamberId: body.chamberId ? parseInt(body.chamberId) : null,
      }),
    },
  });
  if (body.status || isVisitType(body.visitType)) await syncConsultationBill(id);

  return NextResponse.json(appointment);
}

export async function DELETE(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const denied = await denyPatientAccess(req, session.user as any, { appointmentId: parseInt(params.id) });
  if (denied) return denied;

  const id = parseInt(params.id);

  const appointment = await prisma.appointment.findUnique({
    where: { id },
    include: {
      prescription: true,
      _count: { select: { bills: true } },
    },
  });
  if (!appointment) {
    return NextResponse.json({ error: "Appointment not found" }, { status: 404 });
  }

  // Medical and billing records must be retained: only an empty appointment (booked by mistake) can be deleted.
  // The consultation bill made at booking goes with it, as long as nothing was paid on it.
  const emptyVisit = !hasClinicalContent(appointment.prescription);
  if (emptyVisit && appointment._count.bills > 0) {
    await syncVisitBill(id, appointment.patientId, "consultation", 0, "");
  }
  if (!emptyVisit || (await prisma.bill.count({ where: { appointmentId: id } })) > 0) {
    return NextResponse.json(
      { error: "This appointment has clinical or billing records and can't be deleted. Set its status to Cancelled instead." },
      { status: 409 }
    );
  }

  await prisma.$transaction([
    prisma.prescription.deleteMany({ where: { appointmentId: id } }),
    prisma.appointment.delete({ where: { id } }),
  ]);

  return NextResponse.json({ success: true });
}

type PrescriptionRow = {
  chiefComplaints: string[];
  systemicAlerts: string[];
  investigations: unknown;
  onExamination: string[];
  vitals: unknown;
  referral: unknown;
  specialNote: string | null;
  diagnosis: string[];
  medicines: unknown;
  medicineHistory: unknown;
  suggestions: unknown;
  department: unknown;
  nextVisitDate: Date | null;
};

/** True when a JSON object has at least one non-empty string value. */
function hasAnyValue(v: unknown): boolean {
  return !!v && typeof v === "object" && Object.values(v as object).some((x) => typeof x === "string" && x.trim() !== "");
}

/** True when anything clinical was written into the prescription (empty arrays/objects don't count). */
function hasClinicalContent(p: PrescriptionRow | null): boolean {
  if (!p) return false;
  const filled = (v: unknown) =>
    v !== null && v !== undefined && v !== "" &&
    !(Array.isArray(v) && v.length === 0) &&
    !(typeof v === "object" && !Array.isArray(v) && Object.keys(v as object).length === 0);
  return [
    p.chiefComplaints, p.systemicAlerts, p.investigations, p.diagnosis,
    p.medicines, p.medicineHistory, p.suggestions,
    p.department, p.nextVisitDate, p.onExamination, p.specialNote,
  ].some(filled) || hasAnyValue(p.vitals) || hasAnyValue(p.referral);
}
