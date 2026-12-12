import { NextRequest, NextResponse } from "next/server";
import { normalizeAnaesthetic } from "@/lib/rx-safety";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { recordVersion, recordBillChanges, safely } from "@/lib/record-history";
import { denyPatientAccess, denyUnlessClinical } from "@/lib/access";
import { normalizeInvestigations } from "@/lib/investigations";
import { syncInvestigationBill } from "@/lib/investigation-billing";
import { normalizeStringList, normalizeVitals, normalizeReferral } from "@/lib/prescription-extras";
import type { Prisma } from "@prisma/client";
import { sameText, uniqueBy, uniqueJson, uniqueStrings } from "@/lib/dedupe";

export async function GET(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const denied = await denyPatientAccess(req, session.user as any, { appointmentId: parseInt(params.id) });
  if (denied) return denied;

  const prescription = await prisma.prescription.findUnique({
    where: { appointmentId: parseInt(params.id) },
  });

  if (!prescription) {
    return NextResponse.json(
      { error: "Prescription not found" },
      { status: 404 }
    );
  }

  return NextResponse.json(prescription);
}

export async function PUT(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const notAllowed = denyUnlessClinical(session.user as any, "save prescriptions");
  if (notAllowed) return notAllowed;
  const denied = await denyPatientAccess(req, session.user as any, { appointmentId: parseInt(params.id) });
  if (denied) return denied;

  const body = await req.json();
  const appointmentId = parseInt(params.id);

  // Never store the same entry twice in a prescription list
  for (const key of ["chiefComplaints", "medicalHistory", "systemicAlerts", "diagnosis"]) {
    if (Array.isArray(body[key])) body[key] = uniqueStrings(body[key]);
  }
  if (Array.isArray(body.medicines)) body.medicines = uniqueJson(body.medicines);
  if (Array.isArray(body.suggestions)) {
    body.suggestions = uniqueBy(
      body.suggestions.filter((s: unknown) => s && typeof s === "object" && sameText((s as { name?: unknown }).name)),
      (s: { name?: unknown; type?: unknown }) => `${sameText(s.type)}|${sameText(s.name)}`
    );
  }

  // Get appointment to find patient ID and chamber ID
  const appointment = await prisma.appointment.findUnique({
    where: { id: appointmentId },
    select: { patientId: true, chamberId: true },
  });

  if (!appointment) {
    return NextResponse.json(
      { error: "Appointment not found" },
      { status: 404 }
    );
  }

  const userId = (session.user as any).id;
  const billSelect = {
    id: true, billNumber: true, treatmentType: true, treatmentDescription: true, subtotal: true,
    discountType: true, discountValue: true, discountReason: true, netAmount: true, paidAmount: true,
    dueAmount: true, billStatus: true,
  } as const;
  const [previousRx, previousBills] = await Promise.all([
    prisma.prescription.findUnique({ where: { appointmentId } }),
    prisma.bill.findMany({ where: { appointmentId }, select: billSelect }),
  ]);
  const recordChanges = async (savedRx: unknown) => {
    await safely(async () => {
      if (savedRx && typeof savedRx === "object" && "id" in savedRx) {
        await recordVersion({
          entity: "prescription",
          entityId: Number((savedRx as { id: unknown }).id),
          patientId: appointment.patientId,
          userId,
          before: previousRx,
          after: savedRx,
        });
      }
      const bills = await prisma.bill.findMany({ where: { appointmentId }, select: billSelect });
      await recordBillChanges(previousBills, bills, { patientId: appointment.patientId, userId });
    });
  };

  const prescription = await prisma.prescription.upsert({
    where: { appointmentId },
    update: {
      ...(body.chiefComplaints !== undefined && {
        chiefComplaints: body.chiefComplaints,
      }),
      ...(body.medicalHistory !== undefined && {
        systemicAlerts: body.medicalHistory,
      }),
      ...(body.investigations !== undefined && {
        investigations: normalizeInvestigations(body.investigations) as unknown as Prisma.InputJsonValue,
      }),
      ...(body.diagnosis !== undefined && { diagnosis: body.diagnosis }),
      ...(body.onExamination !== undefined && {
        onExamination: normalizeStringList(body.onExamination),
      }),
      ...(body.vitals !== undefined && {
        vitals: normalizeVitals(body.vitals) as unknown as Prisma.InputJsonValue,
      }),
      ...(body.referral !== undefined && {
        referral: normalizeReferral(body.referral) as unknown as Prisma.InputJsonValue,
      }),
      ...(body.anaesthetic !== undefined && {
        anaesthetic: normalizeAnaesthetic(body.anaesthetic) as unknown as Prisma.InputJsonValue,
      }),
      ...(body.specialNote !== undefined && {
        specialNote: typeof body.specialNote === "string" ? body.specialNote.slice(0, 5000) : null,
      }),
      ...(body.medicines !== undefined && { medicines: body.medicines }),
      ...(body.medicineHistory !== undefined && { medicineHistory: body.medicineHistory }),
      ...(body.suggestions !== undefined && { suggestions: body.suggestions }),
      ...(body.department !== undefined && {
        department: body.department,
      }),
      ...(body.nextVisitDate !== undefined && {
        nextVisitDate: body.nextVisitDate ? new Date(body.nextVisitDate) : null,
      }),
    },
    create: {
      appointmentId,
      chiefComplaints: body.chiefComplaints || [],
      systemicAlerts: body.medicalHistory || body.systemicAlerts || [],
      investigations: normalizeInvestigations(body.investigations) as unknown as Prisma.InputJsonValue,
      diagnosis: body.diagnosis || [],
      onExamination: normalizeStringList(body.onExamination),
      vitals: normalizeVitals(body.vitals) as unknown as Prisma.InputJsonValue,
      referral: normalizeReferral(body.referral) as unknown as Prisma.InputJsonValue,
      anaesthetic: normalizeAnaesthetic(body.anaesthetic) as unknown as Prisma.InputJsonValue,
      specialNote: typeof body.specialNote === "string" ? body.specialNote.slice(0, 5000) : null,
      medicines: body.medicines || [],
      medicineHistory: body.medicineHistory || [],
      suggestions: body.suggestions || [],
      department: body.department || {},
      nextVisitDate: body.nextVisitDate ? new Date(body.nextVisitDate) : null,
    },
  });

  // Tests marked "Done here" make up this visit's investigation bill
  if (body.investigations !== undefined) {
    try {
      await syncInvestigationBill(
        appointmentId,
        appointment.patientId,
        normalizeInvestigations(prescription.investigations)
      );
    } catch (err) {
      console.error("Failed to update the investigation bill:", err);
      await recordChanges(prescription);
      return NextResponse.json({ error: "Saved, but the investigation bill could not be updated" }, { status: 500 });
    }
  }

  await recordChanges(prescription);
  return NextResponse.json(prescription);
}
