import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { denyPatientAccess, denyUnlessClinical } from "@/lib/access";
import { isTreatmentStatus, recordTeeth } from "@/lib/tooth-history";
import { syncBillTreatmentStatus } from "@/lib/treatment-bill-status";
import type { DiagnosisRecord } from "@/lib/types";

/**
 * Set the status of one treatment of this visit, for the given teeth.
 * Used from a later appointment to close work that was left open.
 */
export async function POST(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const notAllowed = denyUnlessClinical(session.user as any, "change treatment status");
  if (notAllowed) return notAllowed;
  const appointmentId = parseInt(params.id);
  const denied = await denyPatientAccess(req, session.user as any, { appointmentId });
  if (denied) return denied;

  const body = await req.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim().toLowerCase() : "";
  const teeth: string[] = Array.isArray(body?.teeth) ? body.teeth.map((t: unknown) => String(t)) : [];
  if (!name || teeth.length === 0 || !isTreatmentStatus(body?.status)) {
    return NextResponse.json({ error: "name, teeth and a valid status are required" }, { status: 400 });
  }

  const note = typeof body.note === "string" ? body.note.trim().slice(0, 200) : "";

  const prescription = await prisma.prescription.findUnique({ where: { appointmentId } });
  const records = Array.isArray(prescription?.treatmentPlans)
    ? (prescription!.treatmentPlans as unknown as DiagnosisRecord[])
    : [];

  let changed = 0;
  const updated = records.map((record) => {
    if (record?.treatment_plan?.trim().toLowerCase() !== name) return record;
    if (!recordTeeth(record).some((t) => teeth.includes(t))) return record;
    changed++;
    const next: DiagnosisRecord = { ...record, status: body.status };
    if (note) next.status_note = note;
    else delete next.status_note;
    return next;
  });
  if (!prescription || changed === 0) {
    return NextResponse.json({ error: "That treatment was not found on this visit" }, { status: 404 });
  }

  await prisma.prescription.update({
    where: { appointmentId },
    data: { treatmentPlans: updated as any },
  });
  await syncBillTreatmentStatus(appointmentId, updated);
  return NextResponse.json({ updated: changed });
}

