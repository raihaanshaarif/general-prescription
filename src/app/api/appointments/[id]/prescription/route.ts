import { NextRequest, NextResponse } from "next/server";
import { normalizeAnaesthetic } from "@/lib/rx-safety";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { recordVersion, recordBillChanges, safely } from "@/lib/record-history";
import { syncBillTreatmentStatus } from "@/lib/treatment-bill-status";
import { denyPatientAccess, denyUnlessClinical } from "@/lib/access";
import { lockLedger, syncLedgerTotals } from "@/lib/ledger";
import { normalizeInvestigations } from "@/lib/investigations";
import { syncInvestigationBill } from "@/lib/investigation-billing";
import { normalizeStringList, normalizeVitals, normalizeReferral } from "@/lib/prescription-extras";
import type { Prisma } from "@prisma/client";
import { sameText, uniqueBy, uniqueJson, uniqueStrings } from "@/lib/dedupe";
import {
  calculateNetAmount,
  calculateDueAmount,
  determineBillStatus,
  roundCurrency,
} from "@/lib/ledger-calculations";
import { dateStamp } from "@/lib/clinic-time";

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
  for (const key of ["chiefComplaints", "medicalHistory", "systemicAlerts", "dentalHistory", "diagnosis"]) {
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
      ...(body.dentalHistory !== undefined && {
        dentalHistory: body.dentalHistory,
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
      ...(body.treatmentPlans !== undefined && {
        treatmentPlans: body.treatmentPlans,
      }),
      ...(body.medicines !== undefined && { medicines: body.medicines }),
      ...(body.medicineHistory !== undefined && { medicineHistory: body.medicineHistory }),
      ...(body.suggestions !== undefined && { suggestions: body.suggestions }),
      ...(body.teethDrawing !== undefined && {
        teethDrawing: body.teethDrawing,
      }),
      ...(body.teethType !== undefined && {
        teethType: body.teethType,
      }),
      ...(body.department !== undefined && {
        department: body.department,
      }),
      ...(body.planRecords !== undefined && {
        planRecords: body.planRecords,
      }),
      ...(body.nextVisitDate !== undefined && {
        nextVisitDate: body.nextVisitDate ? new Date(body.nextVisitDate) : null,
      }),
    },
    create: {
      appointmentId,
      chiefComplaints: body.chiefComplaints || [],
      systemicAlerts: body.medicalHistory || body.systemicAlerts || [],
      dentalHistory: body.dentalHistory || [],
      investigations: normalizeInvestigations(body.investigations) as unknown as Prisma.InputJsonValue,
      diagnosis: body.diagnosis || [],
      onExamination: normalizeStringList(body.onExamination),
      vitals: normalizeVitals(body.vitals) as unknown as Prisma.InputJsonValue,
      referral: normalizeReferral(body.referral) as unknown as Prisma.InputJsonValue,
      anaesthetic: normalizeAnaesthetic(body.anaesthetic) as unknown as Prisma.InputJsonValue,
      specialNote: typeof body.specialNote === "string" ? body.specialNote.slice(0, 5000) : null,
      treatmentPlans: body.treatmentPlans || [],
      medicines: body.medicines || [],
      medicineHistory: body.medicineHistory || [],
      suggestions: body.suggestions || [],
      teethDrawing: body.teethDrawing || "",
      teethType: body.teethType || "Permanent",
      department: body.department || {},
      planRecords: body.planRecords || {},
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

  // Create billing entry if treatment plans are being saved
  if (body.treatmentPlans && Array.isArray(body.treatmentPlans) && body.treatmentPlans.length > 0) {
    // Calculate total from treatment items
    let billingTotal = 0;
    let discountAmount = 0;

    body.treatmentPlans.forEach((record: any) => {
      if (record.treatment_items && Array.isArray(record.treatment_items)) {
        record.treatment_items.forEach((item: any) => {
          const unitPrice = Number(item.unitPrice || 0);
          const qty = Number(item.qty || 1);
          billingTotal += unitPrice * qty;
        });
      }
    });

    // Get discount info from first treatment record (shared across all)
    if (body.treatmentPlans[0]) {
      const firstRecord = body.treatmentPlans[0];
      const discountValue = firstRecord.discount_value || 0;
      const discountType = firstRecord.discount_type || "percent";

      if (billingTotal > 0) {
        discountAmount =
          discountType === "percent"
            ? (billingTotal * discountValue) / 100
            : discountValue;
      }
    }

    if (billingTotal > 0) {
      const billDate = new Date();
      const billPrefix = `TP-${dateStamp(billDate)}`;

      const treatmentNames = body.treatmentPlans
        .map((record: any) => record.treatment_plan)
        .filter((name: any) => typeof name === "string" && name.trim().length > 0);

      const treatmentDescription = Array.from(new Set(treatmentNames))
        .slice(0, 6)
        .join(", ") || "Treatment Plan";

      const teethSet = new Set<string>();
      body.treatmentPlans.forEach((record: any) => {
        [record.ult, record.urt, record.llt, record.lrt]
          .filter((val: any) => typeof val === "string" && val.trim())
          .forEach((val: string) => {
            val
              .split(",")
              .map((tooth) => tooth.trim())
              .filter(Boolean)
              .forEach((tooth) => teethSet.add(tooth));
          });
      });

      const treatmentTeeth = Array.from(teethSet).join(",");
      const discountType = discountAmount > 0 && body.treatmentPlans[0]?.discount_type === "percent"
        ? "percent"
        : "fixed";
      const discountValue = roundCurrency(discountAmount);
      const subtotal = roundCurrency(billingTotal);
      const netAmount = roundCurrency(
        calculateNetAmount(subtotal, discountType, discountValue)
      );

      await prisma.$transaction(async (tx) => {
        const ledger = await tx.patientLedger.upsert({
          where: { patientId: appointment.patientId },
          update: {},
          create: { patientId: appointment.patientId },
        });
        await lockLedger(tx, ledger.id);

        const existingBill = await tx.bill.findFirst({
          where: {
            appointmentId,
            treatmentType: "treatment_plan",
          },
        });

        let billNumber = existingBill?.billNumber;
        if (!billNumber) {
          const lastBill = await tx.bill.findFirst({
            where: { billNumber: { startsWith: billPrefix } },
            orderBy: { billNumber: "desc" },
            select: { billNumber: true },
          });
          const lastSequence = lastBill?.billNumber
            ? parseInt(lastBill.billNumber.split("-").pop() || "0", 10)
            : 0;
          billNumber = `${billPrefix}-${String(lastSequence + 1).padStart(3, "0")}`;
        }

        const paidAmount = roundCurrency(existingBill?.paidAmount || 0);
        // Approved adjustments lower what is due; recomputing from net - paid alone would erase them.
        const adjusted = existingBill
          ? roundCurrency(
              Number((await tx.billAdjustment.aggregate({
                where: { billId: existingBill.id, status: "approved" },
                _sum: { adjustmentAmount: true },
              }))._sum.adjustmentAmount ?? 0)
            )
          : 0;
        const dueAmount = roundCurrency(calculateDueAmount(netAmount, paidAmount + adjusted));
        const isWrittenOff = existingBill?.billStatus === "written-off";
        const billStatus = determineBillStatus(netAmount, paidAmount + adjusted, isWrittenOff);

        if (existingBill) {
          await tx.bill.update({
            where: { id: existingBill.id },
            data: {
              treatmentType: "treatment_plan",
              treatmentTeeth,
              treatmentDescription,
              treatmentStartDate: billDate,
              subtotal,
              discountType,
              discountValue,
              netAmount,
              dueAmount,
              billStatus,
            },
          });
        } else {
          await tx.bill.create({
            data: {
              billNumber,
              patientId: appointment.patientId,
              ledgerId: ledger.id,
              appointmentId,
              treatmentType: "treatment_plan",
              treatmentTeeth,
              treatmentDescription,
              treatmentStartDate: billDate,
              subtotal,
              discountType,
              discountValue,
              netAmount,
              paidAmount,
              dueAmount,
              billStatus,
            },
          });
        }

        await syncLedgerTotals(tx, ledger.id);
      });
    }
  }

  if (Array.isArray(body.treatmentPlans)) {
    await syncBillTreatmentStatus(appointmentId, body.treatmentPlans);
  }
  await recordChanges(prescription);
  return NextResponse.json(prescription);
}
