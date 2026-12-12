import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { denyPatientAccess } from "@/lib/access";
import { validateBody, updatePatientSchema } from "@/lib/validations";
import { nameKey, patientsWithPhone, phoneKey } from "@/lib/patient-duplicates";

export async function GET(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const denied = await denyPatientAccess(req, session.user as any, { patientId: parseInt(params.id) });
  if (denied) return denied;

  const patient = await prisma.patient.findUnique({
    where: { id: parseInt(params.id) },
    include: {
      appointments: {
        include: { doctor: { select: { id: true, firstName: true, lastName: true, designation: true } }, prescription: true },
        orderBy: { datetime: "desc" },
      },
    },
  });

  if (!patient) {
    return NextResponse.json({ error: "Patient not found" }, { status: 404 });
  }

  return NextResponse.json(patient);
}

export async function PUT(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const denied = await denyPatientAccess(req, session.user as any, { patientId: parseInt(params.id) });
  if (denied) return denied;

  const body = await req.json();

  const validation = validateBody(updatePatientSchema, body);
  if (!validation.success) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }
  const data = validation.data;

  // Changing the name or phone must not turn this patient into a copy of another one: the same
  // name on the same number is the same person. Other edits are never held up by this.
  const patientId = parseInt(params.id);
  const before = await prisma.patient.findUnique({ where: { id: patientId }, select: { name: true, phone: true } });
  const newName = data.name ?? before?.name ?? "";
  if (before && (nameKey(before.name) !== nameKey(newName) || phoneKey(before.phone) !== phoneKey(data.phone))) {
    const twin = (await patientsWithPhone(data.phone)).find((p) => p.id !== patientId && nameKey(p.name) === nameKey(newName));
    if (twin) {
      return NextResponse.json(
        { error: `${twin.name} (PIDN-${twin.patientNo}) is already registered with this phone number. Two patients can't have the same name and number.`, duplicate: twin },
        { status: 409 }
      );
    }
  }

  try {
    const patient = await prisma.patient.update({
      where: { id: parseInt(params.id) },
      data: {
        name: data.name,
        phone: data.phone || null,
        email: data.email || null,
        gender: data.gender || null,
        dob: data.dob ? new Date(data.dob) : null,
        age: data.age ?? null,
        bloodGroup: data.bloodGroup || null,
        address: data.address || null,
        occupation: data.occupation || null,
      },
    });

    return NextResponse.json(patient);
  } catch (err: any) {
    console.error("Failed to update patient:", err);
    return NextResponse.json(
      { error: "Failed to update patient" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const denied = await denyPatientAccess(req, session.user as any, { patientId: parseInt(params.id) });
  if (denied) return denied;

  const user = session.user as any;
  if (user.userType !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // Soft delete: medical and billing records must be retained, so the row stays and is hidden everywhere.
  await prisma.patient.update({
    where: { id: parseInt(params.id) },
    data: { deletedAt: new Date() },
  });

  return NextResponse.json({ success: true });
}
