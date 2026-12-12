import { findBookingConflicts, nextSerial } from "@/lib/appointment-serial";
import { NextRequest, NextResponse } from "next/server";
import { prisma, currentLicenseId } from "@/lib/db";
import { nextAppointmentNo } from "@/lib/patient-number";
import { auth } from "@/lib/auth";
import { denyPatientAccess, auditRequest } from "@/lib/access";
import { getActiveChamberId } from "@/lib/active-chamber";
import { syncConsultationBill } from "@/lib/investigation-billing";
import { validateBody, createAppointmentSchema } from "@/lib/validations";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await auditRequest(req, session.user as any);

  const user = session.user as any;
  const { searchParams } = new URL(req.url);
  const filter = searchParams.get("filter");
  const status = searchParams.get("status");
  const chamberId = await getActiveChamberId();

  let where: any = {};

  // Chamber-scoped (admin without chamber sees all)
  if (chamberId) {
    where.chamberId = chamberId;
  }

  // Role-based filtering
  // A doctor sees their own appointments; staff see every doctor's in the chamber.
  if (user.userType === "doctor") {
    where.doctorId = user.id;
  } else if (!chamberId && user.userType !== "admin" && user.userType !== "superadmin") {
    where.chamber = { staffChambers: { some: { staffId: Number(user.id) } } };
  }

  if (status) {
    where.status = status;
  }
  // Booking screens ask for one doctor's day: ?doctor=ID
  const doctor = parseInt(searchParams.get("doctor") || "");
  if (Number.isInteger(doctor) && !where.doctorId) {
    where.doctorId = doctor;
  }

  // Calendar passes the visible range: ?from=ISO&to=ISO
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  if (from && to) {
    where.datetime = { gte: new Date(from), lt: new Date(to) };
  }

  if (filter === "today") {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date();
    todayEnd.setHours(23, 59, 59, 999);
    where.datetime = { gte: todayStart, lte: todayEnd };
  } else if (filter === "upcoming") {
    where.datetime = { gte: new Date() };
  }

  const appointments = await prisma.appointment.findMany({
    where,
    include: {
      patient: { select: { id: true, patientNo: true, name: true, phone: true } },
      doctor: { select: { id: true, firstName: true, lastName: true } },
      chamber: { select: { id: true, name: true } },
    },
    orderBy: { datetime: "desc" },
    take: 1000, // shortcut: hard cap instead of pagination; callers should pass from/to or filter.
  });

  return NextResponse.json(appointments);
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const activeChamberId = await getActiveChamberId();

  const validation = validateBody(createAppointmentSchema, body);
  if (!validation.success) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }
  const data = validation.data;
  const denied = await denyPatientAccess(req, session.user as any, { patientId: data.patientId });
  if (denied) return denied;

  // Use chamber from body if specified, otherwise use active chamber
  const chamberId = data.chamberId ?? activeChamberId;
  const datetime = new Date(data.datetime);
  if (isNaN(datetime.getTime())) {
    return NextResponse.json({ error: "Pick a valid date and time" }, { status: 400 });
  }

  // Warn about a double booking; the receptionist can still book after reading it
  if (!data.force) {
    const conflicts = await findBookingConflicts({ patientId: data.patientId, doctorId: data.doctorId, datetime });
    if (conflicts.length > 0) {
      return NextResponse.json({ error: "Possible double booking", conflicts, needsConfirm: true }, { status: 409 });
    }
  }

  try {
    const appointment = await prisma.$transaction(async (tx) => {
      const serial = await nextSerial(tx, data.doctorId, chamberId ?? null, datetime);
      const appointmentNo = await nextAppointmentNo(tx, await currentLicenseId());
      const created = await tx.appointment.create({
        data: {
          appointmentNo,
          patientId: data.patientId,
          doctorId: data.doctorId,
          chamberId,
          datetime,
          serial,
          status: "Pending",
          department: data.department || [],
          notes: data.notes || null,
          visitType: data.visitType ?? "new",
        },
      });
      // Create empty prescription for this appointment
      await tx.prescription.create({ data: { appointmentId: created.id } });
      return created;
    });
    await syncConsultationBill(appointment.id);

    return NextResponse.json(appointment, { status: 201 });
  } catch (err: any) {
    console.error("Failed to create appointment:", err);
    return NextResponse.json(
      { error: "Failed to create appointment" },
      { status: 500 }
    );
  }
}
