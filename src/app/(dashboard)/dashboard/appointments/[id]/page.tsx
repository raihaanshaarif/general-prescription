import { prisma } from "@/lib/db";
import { EMPTY_ANAESTHETIC, normalizeAnaesthetic } from "@/lib/rx-safety";
import { resolvePrintLayout } from "@/lib/print-layout";
import { auth } from "@/lib/auth";
import { canViewPatientPage, canWriteClinical } from "@/lib/access";
import { redirect, notFound } from "next/navigation";
import { AppointmentEditor } from "./appointment-editor";
import { PrintOnlyView } from "./print-only-view";
import { infantAge } from "@/lib/patient-age";
import { normalizeInvestigations, pendingInvestigations } from "@/lib/investigations";
import { getPatientDues } from "@/lib/patient-dues";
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
    searchParams: Promise<{ view?: string }>;
  }
) {
  const params = await props.params;
  const { view } = await props.searchParams;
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
    investigations,
    diagnoses,
    medicines,
    medicineDosages,
    medicineMeals,
    medicineDurations,
    suggestions,
    settings,
    doctorChambers,
    defaultChamber,
    investigationPrices,
    examinationFindings,
  ] = await Promise.all([
    prisma.chiefComplaint.findMany({ orderBy: { name: "asc" } }),
    prisma.systemicAlert.findMany({ orderBy: { name: "asc" } }),
    prisma.investigation.findMany({ orderBy: { name: "asc" } }),
    prisma.diagnosis.findMany({ orderBy: { name: "asc" } }),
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
  } else if ((patient as any).age != null) {
    age = (patient as any).age;
  }
  // A baby's age prints in months or days
  const ageText = patient.dob ? infantAge(new Date(patient.dob)) ?? undefined : undefined;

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
          diagnosis: true,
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

  // Medical alerts belong to the patient: every alert written at any earlier visit, newest first.
  // A new visit starts with them; a visit already written is offered the ones it does not have.
  const earlierAlerts = Array.from(new Set(previousVisits.flatMap((v) => v.prescription?.systemicAlerts ?? [])));

  const patientDue = (await getPatientDues([appointment.patientId]))[appointment.patientId] ?? 0;

  // Earlier prescriptions that have something to reuse, newest first
  const previousPrescriptions: PreviousPrescription[] = previousVisits
    .map((v) => ({
      appointmentId: v.id,
      date: dateKey(v.datetime),
      visitType: v.visitType,
      doctor: `${v.doctor.firstName} ${v.doctor.lastName}`.trim(),
      complaints: v.prescription?.chiefComplaints ?? [],
      diagnosis: v.prescription?.diagnosis ?? [],
      medicines: (Array.isArray(v.prescription?.medicines) ? v.prescription!.medicines : []) as any,
      advice: (Array.isArray(v.prescription?.suggestions) ? v.prescription!.suggestions : []) as any,
    }))
    .filter((rx) => rx.medicines.length > 0 || rx.advice.length > 0);

  const patientProps = {
    id: patient.id,
    patientNo: patient.patientNo,
    name: patient.name,
    gender: patient.gender || "",
    phone: patient.phone || "",
    address: patient.address || "",
    bloodGroup: patient.bloodGroup || "",
    age,
    ageText,
    currentMedicines: patient.currentMedicines,
    drugAllergies: patient.drugAllergies,
    pregnancyStatus: patient.pregnancyStatus,
    pregnancyNotedAt: patient.pregnancyNotedAt?.toISOString() ?? null,
  };
  const doctorProps = {
    name: `${appointment.doctor.firstName} ${appointment.doctor.lastName}`,
    designation: appointment.doctor.designation || "",
    signature: appointment.doctor.signature,
  };
  const appointmentProps = {
    id: appointment.id,
    appointmentNo: appointment.appointmentNo,
    status: appointment.status,
    datetime: appointment.datetime.toISOString(),
    department: appointment.department,
    visitType: appointment.visitType,
    serial: appointment.serial,
    chamberId: (appointment as any).chamberId || null,
  };
  const paperSettings = {
    companyName: settings?.companyName || "Medical Clinic",
    companyTagline: settings?.companyTagline || "",
    printHeader: settings?.printHeader || "",
    ...printLayout,
  };
  const prescriptionData =
    appointment.prescription
      ? {
          chiefComplaints: appointment.prescription.chiefComplaints,
          medicalHistory: appointment.prescription.systemicAlerts,
          investigations: normalizeInvestigations(appointment.prescription.investigations),
          onExamination: appointment.prescription.onExamination ?? [],
          diagnosis: appointment.prescription.diagnosis ?? [],
          vitals: normalizeVitals(appointment.prescription.vitals),
          referral: normalizeReferral(appointment.prescription.referral),
          anaesthetic: normalizeAnaesthetic(appointment.prescription.anaesthetic),
          specialNote: appointment.prescription.specialNote ?? "",
          medicines: (appointment.prescription.medicines as any) || [],
          medicineHistory: (appointment.prescription.medicineHistory as any) || [],
          suggestions: (appointment.prescription.suggestions as any) || [],
          department: (appointment.prescription.department as any) || {},
          nextVisitDate:
            appointment.prescription.nextVisitDate?.toISOString().split("T")[0] || "",
        }
      : {
          chiefComplaints: [],
          medicalHistory: earlierAlerts,
          investigations: [],
          onExamination: [],
          diagnosis: [],
          vitals: { ...EMPTY_VITALS },
          referral: { ...EMPTY_REFERRAL },
          anaesthetic: { ...EMPTY_ANAESTHETIC },
          specialNote: "",
          medicines: [],
          medicineHistory: [],
          suggestions: [],
          department: {},
          nextVisitDate: "",
        };

  // "View / Print" from an earlier visit: the paper only, so nothing can change it by accident
  if (view === "prescription" && appointment.prescription) {
    return (
      <PrintOnlyView
        backHref={`/dashboard/appointments/${appointment.id}`}
        patient={patientProps}
        doctor={doctorProps}
        appointment={appointmentProps}
        data={prescriptionData as any}
        settings={paperSettings}
      />
    );
  }

  return (
    <AppointmentEditor
      canEditClinical={canWriteClinical(session.user as any)}
      patientDue={patientDue}
      previousPrescriptions={previousPrescriptions}
      earlierAlerts={earlierAlerts}
      lastVisitDate={(previousVisits[0] ? dateKey(previousVisits[0].datetime) : null)}
      lastRx={
        lastRxVisit
          ? {
              date: dateKey(lastRxVisit.datetime),
              medicines: lastRxVisit.prescription!.medicines as any,
            }
          : null
      }
      appointment={appointmentProps}
      patient={patientProps}
      doctor={doctorProps}
      prescription={prescriptionData}
      options={{
        chiefComplaints: chiefComplaints.map((c) => c.name),
        onExamination: examinationFindings.map((f) => f.name),
        // The group each option is listed under, for browsing in the editor
        groups: {
          chiefComplaints: groupsOf(chiefComplaints),
          onExamination: groupsOf(examinationFindings),
          medicalHistory: groupsOf(medicalHistory),
          diagnosis: groupsOf(diagnoses),
        },
        medicalHistory: medicalHistory.map((s) => s.name),
        investigations: investigations.map((i) => ({
          name: i.name,
          inChamber: priceOf.get(i.id)?.inChamber ?? false,
          price: priceOf.get(i.id)?.price ?? 0,
          ...(i.category ? { group: i.category } : {}),
        })),
        diagnoses: diagnoses.map((d) => d.name),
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
      }}
      settings={paperSettings}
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
