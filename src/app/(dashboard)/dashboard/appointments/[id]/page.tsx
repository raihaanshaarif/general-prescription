import { prisma } from "@/lib/db";
import { EMPTY_ANAESTHETIC, normalizeAnaesthetic } from "@/lib/rx-safety";
import { resolvePrintLayout } from "@/lib/print-layout";
import { auth } from "@/lib/auth";
import { canViewPatientPage, canWriteClinical } from "@/lib/access";
import { redirect, notFound } from "next/navigation";
import { AppointmentEditor } from "./appointment-editor";
import { normalizeInvestigations, isToothMode, pendingInvestigations } from "@/lib/investigations";
import { getPatientDues } from "@/lib/patient-dues";
import { buildPatientHistory } from "@/lib/tooth-history";
import type { PreviousPrescription } from "@/lib/previous-prescriptions";
import { normalizeVitals, normalizeReferral, EMPTY_VITALS, EMPTY_REFERRAL } from "@/lib/prescription-extras";
import { dateKey } from "@/lib/clinic-time";
import { isRxLanguage, DEFAULT_RX_LANGUAGE, durationOrder } from "@/lib/rx-language";

/** Option name → its group, for the options that have one. */
const groupsOf = (rows: { name: string; category: string | null }[]) =>
  Object.fromEntries(rows.filter((r) => r.category).map((r) => [r.name, r.category as string]));

export default async function AppointmentDetailPage(
  props: {
    params: Promise<{ id: string }>;
    searchParams?: Promise<{ view?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const session = await auth();
  if (!session?.user) redirect("/login");

  const appointment = await prisma.appointment.findUnique({
    where: { id: parseInt(params.id) },
    include: {
      patient: true,
      doctor: true,
      prescription: true,
      chamber: true,
    },
  });

  if (!appointment || !(await canViewPatientPage(session.user as any, appointment.patientId, `view appointment ${appointment.id}`))) notFound();

  // The appointment's doctor writes in one language: offer only that language's dose, meal,
  // duration and advice items
  const rxLanguage = isRxLanguage((appointment.doctor as any)?.rxLanguage) ? (appointment.doctor as any).rxLanguage : DEFAULT_RX_LANGUAGE;

  // Fetch all settings data for dropdowns/datalists
  const [
    chiefComplaints,
    medicalHistory,
    dentalHistory,
    investigations,
    diagnoses,
    treatmentPlans,
    medicines,
    medicineDosages,
    medicineMeals,
    medicineDurations,
    suggestions,
    settings,
    planRecordsSets,
    doctorChambers,
    defaultChamber,
    investigationPrices,
    examinationFindings,
  ] = await Promise.all([
    prisma.chiefComplaint.findMany({ orderBy: { name: "asc" } }),
    prisma.systemicAlert.findMany({ orderBy: { name: "asc" } }),
    prisma.dentalHistory.findMany({ orderBy: { name: "asc" } }),
    prisma.investigation.findMany({ orderBy: { name: "asc" } }),
    prisma.diagnosis.findMany({ orderBy: { name: "asc" } }),
    prisma.treatmentPlan.findMany({ orderBy: { name: "asc" } }),
    prisma.medicine.findMany({ orderBy: { name: "asc" } }),
    prisma.medicineDosage.findMany({ where: { language: rxLanguage }, orderBy: { id: "asc" } }),
    prisma.medicineMeal.findMany({ where: { language: rxLanguage }, orderBy: { id: "asc" } }),
    prisma.medicineDuration.findMany({ where: { language: rxLanguage }, orderBy: { id: "asc" } }),
    // Shared and clinic advice, and the appointment's doctor's own (the client limits it to the clinic)
    prisma.suggestion.findMany({
      where: { language: rxLanguage, OR: [{ doctorId: null }, { doctorId: appointment.doctorId }] },
      orderBy: { name: "asc" },
    }),
    prisma.settings.findFirst(),
    prisma.treatmentPlanRecordsSet.findMany({ orderBy: { name: "asc" } }),
    prisma.doctorChamber.findMany({
      where: { doctorId: appointment.doctorId },
      include: { chamber: true },
    }),
    prisma.chamber.findFirst({ where: { isDefault: true } }),
    // This clinic's prices and in-chamber tests
    prisma.investigationPrice.findMany(),
    prisma.examinationFinding.findMany({ orderBy: { id: "asc" } }),
  ]);
  const priceOf = new Map(investigationPrices.map((p) => [p.investigationId, p]));

  // Calculate patient age - from DOB or direct age field
  const patient = appointment.patient;
  let age: number | null = null;
  if (patient.dob) {
    age = Math.floor(
      (new Date().getTime() - new Date(patient.dob).getTime()) /
        (1000 * 60 * 60 * 24 * 365.25)
    );
  } else if ((patient as any).age) {
    age = (patient as any).age;
  }

  // Determine which chamber's print layout to use
  // Priority: appointment's chamber > default chamber > global settings
  const activeChamber: any = (appointment as any).chamber || defaultChamber || null;
  const availableChambers = doctorChambers.map((dc) => dc.chamber);
  // The paper follows the appointment's doctor at the appointment's chamber, whoever is printing
  const printLayout = await resolvePrintLayout(appointment.doctorId, activeChamber, settings);

  // Tests ordered at the patient's earlier visits that still have no result
  const previousVisits = await prisma.appointment.findMany({
    where: {
      patientId: appointment.patientId,
      id: { not: appointment.id },
      datetime: { lt: appointment.datetime },
      prescription: { isNot: null },
    },
    orderBy: { datetime: "desc" },
    take: 60,
    select: {
      id: true,
      datetime: true,
      visitType: true,
      doctor: { select: { firstName: true, lastName: true } },
      prescription: {
        select: {
          investigations: true,
          medicines: true,
          suggestions: true,
          treatmentPlans: true,
          chiefComplaints: true,
          systemicAlerts: true,
        },
      },
    },
  });
  const pending = pendingInvestigations(
    previousVisits.slice(0, 10).map((v) => ({
      date: dateKey(v.datetime),
      investigations: normalizeInvestigations(v.prescription?.investigations),
    }))
  );

  // Most recent earlier visit that had medicines, for "Repeat last Rx"
  const lastRxVisit = previousVisits.find(
    (v) => Array.isArray(v.prescription?.medicines) && v.prescription.medicines.length > 0
  );

  // Everything done for this patient before today, for the chart and the Previous visits list
  const history = buildPatientHistory(
    previousVisits.map((v) => ({
      appointmentId: v.id,
      date: dateKey(v.datetime),
      visitType: v.visitType,
      doctor: `${v.doctor.firstName} ${v.doctor.lastName}`.trim(),
      chiefComplaints: v.prescription?.chiefComplaints ?? [],
      treatmentPlans: Array.isArray(v.prescription?.treatmentPlans) ? (v.prescription!.treatmentPlans as any) : [],
      tests: normalizeInvestigations(v.prescription?.investigations).map((i) =>
        i.teeth?.length ? `${i.name} ${i.teeth.join(", ")}` : i.name
      ),
      medicines: Array.isArray(v.prescription?.medicines)
        ? (v.prescription!.medicines as any[]).map((m) => [m?.name, m?.duration].filter(Boolean).join(", ")).filter(Boolean)
        : [],
    }))
  );
  // Medical alerts belong to the patient, so a new visit starts with the ones already known
  const carriedAlerts = previousVisits.find((v) => (v.prescription?.systemicAlerts?.length ?? 0) > 0)?.prescription?.systemicAlerts ?? [];

  const patientDue = (await getPatientDues([appointment.patientId]))[appointment.patientId] ?? 0;

  // Earlier prescriptions that have something to reuse, newest first
  const previousPrescriptions: PreviousPrescription[] = previousVisits
    .map((v) => ({
      appointmentId: v.id,
      date: dateKey(v.datetime),
      visitType: v.visitType,
      doctor: `${v.doctor.firstName} ${v.doctor.lastName}`.trim(),
      complaints: v.prescription?.chiefComplaints ?? [],
      diagnosis: history.visits.find((h) => h.appointmentId === v.id)?.diagnosis ?? [],
      medicines: (Array.isArray(v.prescription?.medicines) ? v.prescription!.medicines : []) as any,
      advice: (Array.isArray(v.prescription?.suggestions) ? v.prescription!.suggestions : []) as any,
    }))
    .filter((rx) => rx.medicines.length > 0 || rx.advice.length > 0);

  return (
    <AppointmentEditor
      canEditClinical={canWriteClinical(session.user as any)}
      history={history}
      patientDue={patientDue}
      previousPrescriptions={previousPrescriptions}
      initialView={searchParams?.view === "prescription" ? "medication" : "treatment_plan"}
      lastVisitDate={(previousVisits[0] ? dateKey(previousVisits[0].datetime) : null)}
      lastRx={
        lastRxVisit
          ? {
              date: dateKey(lastRxVisit.datetime),
              medicines: lastRxVisit.prescription!.medicines as any,
            }
          : null
      }
      appointment={{
        id: appointment.id,
        appointmentNo: appointment.appointmentNo,
        status: appointment.status,
        datetime: appointment.datetime.toISOString(),
        department: appointment.department,
        visitType: appointment.visitType,
        serial: appointment.serial,
        chamberId: (appointment as any).chamberId || null,
      }}
      patient={{
        id: patient.id,
        patientNo: patient.patientNo,
        name: patient.name,
        gender: patient.gender || "",
        phone: patient.phone || "",
        address: patient.address || "",
        bloodGroup: patient.bloodGroup || "",
        age,
        currentMedicines: patient.currentMedicines,
        drugAllergies: patient.drugAllergies,
        pregnancyStatus: patient.pregnancyStatus,
        pregnancyNotedAt: patient.pregnancyNotedAt?.toISOString() ?? null,
      }}
      doctor={{
        name: `${appointment.doctor.firstName} ${appointment.doctor.lastName}`,
        designation: appointment.doctor.designation || "",
      }}
      prescription={
        appointment.prescription
          ? {
              chiefComplaints: appointment.prescription.chiefComplaints,
              medicalHistory: appointment.prescription.systemicAlerts,
              dentalHistory: (appointment.prescription as any).dentalHistory || [],
              investigations: normalizeInvestigations(appointment.prescription.investigations),
              onExamination: appointment.prescription.onExamination ?? [],
              vitals: normalizeVitals(appointment.prescription.vitals),
              referral: normalizeReferral(appointment.prescription.referral),
              anaesthetic: normalizeAnaesthetic(appointment.prescription.anaesthetic),
              specialNote: appointment.prescription.specialNote ?? "",
              treatmentPlans: (appointment.prescription.treatmentPlans as any) || [],
              medicines: (appointment.prescription.medicines as any) || [],
              medicineHistory: (appointment.prescription.medicineHistory as any) || [],
              suggestions: (appointment.prescription.suggestions as any) || [],
              teethDrawing: appointment.prescription.teethDrawing || "",
              teethType: (appointment.prescription.teethType as any) || "Permanent",
              department: (appointment.prescription.department as any) || {},
              planRecords: (appointment.prescription.planRecords as any) || {},
              nextVisitDate:
                appointment.prescription.nextVisitDate?.toISOString().split("T")[0] || "",
            }
          : {
              chiefComplaints: [],
              medicalHistory: carriedAlerts,
              dentalHistory: [],
              investigations: [],
              onExamination: [],
              vitals: { ...EMPTY_VITALS },
              referral: { ...EMPTY_REFERRAL },
              anaesthetic: { ...EMPTY_ANAESTHETIC },
              specialNote: "",
              treatmentPlans: [],
              medicines: [],
              medicineHistory: [],
              suggestions: [],
              teethDrawing: "",
              teethType: "Permanent",
              department: {},
              planRecords: {},
              nextVisitDate: "",
            }
      }
      options={{
        chiefComplaints: chiefComplaints.map((c) => c.name),
        onExamination: examinationFindings.map((f) => f.name),
        // The group each option is listed under, for browsing in the editor
        groups: {
          chiefComplaints: groupsOf(chiefComplaints),
          onExamination: groupsOf(examinationFindings),
          medicalHistory: groupsOf(medicalHistory),
          dentalHistory: groupsOf(dentalHistory),
        },
        medicalHistory: medicalHistory.map((s) => s.name),
        dentalHistory: dentalHistory.map((d) => d.name),
        investigations: investigations.map((i) => ({
          name: i.name,
          toothMode: isToothMode(i.toothMode) ? i.toothMode : "none",
          inChamber: priceOf.get(i.id)?.inChamber ?? false,
          price: priceOf.get(i.id)?.price ?? 0,
          ...(i.category ? { group: i.category } : {}),
        })),
        diagnoses: diagnoses.map((d) => d.name),
        treatmentPlans: treatmentPlans.map((t) => t.name),
        medicines: medicines.map((m) => {
          const parts = [m.name];
          if ((m as any).genericName) parts.push(`(${(m as any).genericName})`);
          if ((m as any).company) parts.push(`- ${(m as any).company}`);
          return parts.join(" ");
        }),
        medicineDosages: medicineDosages.map((d) => d.name),
        medicineMeals: medicineMeals.map((m) => m.name),
        medicineDurations: medicineDurations.map((d) => d.name).sort((a, b) => durationOrder(a) - durationOrder(b)),
        rxLanguage,
        suggestions: suggestions.map((s) => ({ name: s.name, type: s.type })),
        planRecordsSets: planRecordsSets.filter((p) => p.type === "plan").map((p) => p.name),
        recordSets: planRecordsSets.filter((p) => p.type === "record").map((p) => p.name),
      }}
      settings={{
        companyName: settings?.companyName || "Dental Clinic",
        companyTagline: settings?.companyTagline || "",
        printHeader: settings?.printHeader || "",
        ...printLayout,
      }}
      chambers={availableChambers.map((c: any) => ({
        id: c.id,
        name: c.name,
        isDefault: c.isDefault,
      }))}
      activeChamberId={(appointment as any).chamberId || null}
      pendingInvestigations={pending}
    />
  );
}
