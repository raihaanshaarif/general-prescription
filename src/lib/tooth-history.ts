/**
 * Patient-wide dental history, built from the prescriptions of earlier visits.
 * Everything here is plain data so the server page can hand it to the client.
 */
import type { DiagnosisRecord, TreatmentStatus } from "./types";

export interface RawVisit {
  appointmentId: number;
  /** YYYY-MM-DD */
  date: string;
  visitType: string;
  doctor: string;
  chiefComplaints: string[];
  treatmentPlans: DiagnosisRecord[];
  tests: string[];
  medicines: string[];
}

export interface ToothEvent {
  date: string;
  appointmentId: number;
  kind: "diagnosis" | "treatment";
  label: string;
  note?: string;
  status?: TreatmentStatus;
  doctor: string;
}

export interface VisitSummary {
  appointmentId: number;
  date: string;
  visitType: string;
  doctor: string;
  complaints: string[];
  diagnosis: string[];
  treatments: string[];
  tests: string[];
  medicines: string[];
}

export type ToothMarkKind = "completed" | "in_progress" | "planned" | "finding" | "today";

export interface ToothMark {
  kind: ToothMarkKind;
  label: string;
}

export interface UnfinishedTreatment {
  name: string;
  teeth: number[];
  date: string;
  appointmentId: number;
  status: Exclude<TreatmentStatus, "completed" | "discontinued">;
}

export interface PatientHistory {
  visits: VisitSummary[];
  /** Tooth number -> events, newest first */
  teeth: Record<string, ToothEvent[]>;
  /** Tooth number -> conditions to draw on the chart (same names the chart overlays use) */
  drawn: Record<string, string[]>;
  marks: Record<string, ToothMark>;
  unfinished: UnfinishedTreatment[];
}

export const EMPTY_HISTORY: PatientHistory = { visits: [], teeth: {}, drawn: {}, marks: {}, unfinished: [] };

export const TREATMENT_STATUS_LABEL: Record<TreatmentStatus, string> = {
  completed: "Done",
  in_progress: "In progress",
  planned: "Planned",
  discontinued: "Discontinued",
};

export function isTreatmentStatus(value: unknown): value is TreatmentStatus {
  return value === "completed" || value === "in_progress" || value === "planned" || value === "discontinued";
}

/**
 * A treatment with no status is taken as done when it sits in the first sitting of
 * the plan (that is how records made before statuses existed should read) and as
 * planned when it was scheduled for a later sitting.
 */
export function effectiveStatus(record: Pick<DiagnosisRecord, "status" | "visitNumber">): TreatmentStatus {
  if (isTreatmentStatus(record.status)) return record.status;
  return (record.visitNumber ?? 1) > 1 ? "planned" : "completed";
}

export function recordTeeth(record: DiagnosisRecord): string[] {
  return [record.urt, record.ult, record.llt, record.lrt]
    .flatMap((q) => (q || "").split(","))
    .map((t) => t.trim())
    .filter(Boolean);
}

/** Short tag that fits under a tooth, e.g. "Root Canal Treatment - 2 Root" -> "RCT" */
export function shortLabel(name: string): string {
  if (/root canal/i.test(name)) return "RCT";
  if (/extraction/i.test(name)) return "Extract";
  const first = name.trim().split(/[\s(]+/)[0] || name;
  return first.length > 8 ? `${first.slice(0, 7)}.` : first;
}

/** Findings that a finished treatment on the same tooth resolves, so they are no longer drawn */
const RESOLVED_BY_TREATMENT = new Set(["Caries", "Fractured", "Worn"]);

const push = <T,>(map: Record<string, T[]>, key: string, value: T) => {
  (map[key] ||= []).push(value);
};

/** @param visits earlier visits of the patient, in any order */
export function buildPatientHistory(visits: RawVisit[]): PatientHistory {
  const oldestFirst = [...visits].sort((a, b) => a.date.localeCompare(b.date) || a.appointmentId - b.appointmentId);
  const teeth: Record<string, ToothEvent[]> = {};
  const summaries: VisitSummary[] = [];
  // Latest word on each treatment of each tooth: a later visit overrides an earlier one
  const latest = new Map<string, { tooth: string; name: string; status: TreatmentStatus; date: string; appointmentId: number }>();

  for (const visit of oldestFirst) {
    const diagnosis: string[] = [];
    const treatments: string[] = [];

    for (const record of visit.treatmentPlans || []) {
      const recordTeethList = recordTeeth(record);
      if (recordTeethList.length === 0) continue;
      const diagnosisName = record.dental_diagnosis?.trim();
      const treatmentName = record.treatment_plan?.trim();

      if (diagnosisName) {
        diagnosis.push(`${recordTeethList.join(", ")} ${diagnosisName}`);
        for (const tooth of recordTeethList) {
          push(teeth, tooth, {
            date: visit.date,
            appointmentId: visit.appointmentId,
            kind: "diagnosis",
            label: diagnosisName,
            note: record.diagnosis_note?.trim() || undefined,
            doctor: visit.doctor,
          });
        }
      } else if (treatmentName) {
        const status = effectiveStatus(record);
        treatments.push(
          `${recordTeethList.join(", ")} ${treatmentName}${status === "completed" ? "" : ` (${TREATMENT_STATUS_LABEL[status].toLowerCase()})`}`
        );
        for (const tooth of recordTeethList) {
          push(teeth, tooth, {
            date: visit.date,
            appointmentId: visit.appointmentId,
            kind: "treatment",
            label: treatmentName,
            note: [record.treatment_items?.[0]?.note?.trim(), record.status_note?.trim()].filter(Boolean).join(" · ") || undefined,
            status,
            doctor: visit.doctor,
          });
          latest.set(`${tooth}|${treatmentName.toLowerCase()}`, {
            tooth,
            name: treatmentName,
            status,
            date: visit.date,
            appointmentId: visit.appointmentId,
          });
        }
      }
    }

    summaries.push({
      appointmentId: visit.appointmentId,
      date: visit.date,
      visitType: visit.visitType,
      doctor: visit.doctor,
      complaints: visit.chiefComplaints || [],
      diagnosis,
      treatments,
      tests: visit.tests || [],
      medicines: visit.medicines || [],
    });
  }

  const drawn: Record<string, string[]> = {};
  const marks: Record<string, ToothMark> = {};

  for (const [tooth, events] of Object.entries(teeth)) {
    events.reverse(); // newest first
    const current = [...latest.values()].filter((t) => t.tooth === tooth);
    const done = current.filter((t) => t.status === "completed");
    const lastDone = done.map((t) => t.date).sort().pop();

    const names = new Set<string>();
    for (const event of events) {
      if (event.kind !== "diagnosis") continue;
      if (RESOLVED_BY_TREATMENT.has(event.label) && lastDone && lastDone >= event.date) continue;
      names.add(event.label);
    }
    // Planned work is not in the mouth yet and discontinued work never got there,
    // so only treatment that is under way or finished is drawn
    for (const t of current) if (t.status === "completed" || t.status === "in_progress") names.add(t.name);
    if (names.size) drawn[tooth] = [...names];

    const byDate = (a: { date: string }, b: { date: string }) => b.date.localeCompare(a.date);
    const inProgress = current.filter((t) => t.status === "in_progress").sort(byDate)[0];
    const planned = current.filter((t) => t.status === "planned").sort(byDate)[0];
    const finished = [...done].sort(byDate)[0];
    if (inProgress) marks[tooth] = { kind: "in_progress", label: shortLabel(inProgress.name) };
    else if (planned) marks[tooth] = { kind: "planned", label: shortLabel(planned.name) };
    else if (finished) marks[tooth] = { kind: "completed", label: shortLabel(finished.name) };
    else marks[tooth] = { kind: "finding", label: shortLabel(events[0].label) };
  }

  // Unfinished work, one line per treatment and visit
  const grouped = new Map<string, UnfinishedTreatment>();
  for (const t of latest.values()) {
    if (t.status === "completed" || t.status === "discontinued") continue;
    const key = `${t.appointmentId}|${t.name.toLowerCase()}|${t.status}`;
    const entry = grouped.get(key) || { name: t.name, teeth: [], date: t.date, appointmentId: t.appointmentId, status: t.status };
    entry.teeth.push(Number(t.tooth));
    grouped.set(key, entry);
  }
  const unfinished = [...grouped.values()]
    .map((u) => ({ ...u, teeth: u.teeth.sort((a, b) => a - b) }))
    .sort((a, b) => b.date.localeCompare(a.date));

  return { visits: summaries.reverse(), teeth, drawn, marks, unfinished };
}

/**
 * The treatment status of a visit's treatment-plan bill, taken from the statuses on
 * the chart: completed when every treatment is done, abandoned when all left are
 * discontinued, in-progress once any work has started, otherwise pending.
 */
export function billTreatmentStatus(records: Pick<DiagnosisRecord, "status" | "visitNumber">[]): string {
  const statuses = records.map(effectiveStatus);
  if (statuses.length === 0) return "pending";
  const open = statuses.filter((s) => s !== "completed" && s !== "discontinued");
  if (open.length === 0) {
    return statuses.every((s) => s === "discontinued") ? "abandoned" : "completed";
  }
  return statuses.some((s) => s === "completed" || s === "in_progress") ? "in-progress" : "pending";
}
