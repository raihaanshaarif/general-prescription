import type { Anaesthetic } from "./rx-safety";
import type { InvestigationItem } from "./investigations";
import type { Vitals, Referral } from "./prescription-extras";
import type { TaperStep } from "./medicine-taper";
import { UserType } from "@prisma/client";

export interface SessionUser {
  id: number;
  name: string;
  email: string;
  userType: UserType;
  firstName: string;
  lastName: string;
  picture: string;
  doctorId: number | null;
  subscriptionPlan: string;
}

export interface NavItem {
  title: string;
  href?: string;
  icon: string;
  children?: NavItem[];
  roles?: UserType[];
}

// ==================== PRESCRIPTION DATA TYPES ====================

export interface TreatmentRecordItem {
  name: string;
  qty: number;
  unitPrice: number;
  note?: string;
}

export type TreatmentStatus = "planned" | "in_progress" | "completed" | "discontinued";

export interface DiagnosisRecord {
  ult: string;  // Upper Left Teeth (comma-separated)
  urt: string;  // Upper Right Teeth
  llt: string;  // Lower Left Teeth
  lrt: string;  // Lower Right Teeth
  dental_diagnosis: string;
  treatment_plan: string;
  diagnosis_note?: string;
  // Treatment plan details (optional, for records with treatment_plan filled)
  treatment_items?: TreatmentRecordItem[];
  discount_value?: number;
  discount_type?: "percent" | "amount";
  plan_notes?: string;
  // Visit tracking (optional, indicates which visit this treatment belongs to)
  visitNumber?: number;
  /** Treatment records only. Missing means done, see src/lib/tooth-history.ts */
  status?: TreatmentStatus;
  /** Optional reason, e.g. why a treatment was discontinued */
  status_note?: string;
  // Healing period tracking (optional, indicates position in timeline)
  healingDays?: number;
  healingIndex?: number;
}

export interface Medicine {
  name: string;
  dosage_type: string;
  dose: string;
  duration: string;
  meal: string;
  others_instruction: string;
  /** Tapering: steps after the first dose/duration, see src/lib/medicine-taper.ts */
  taper?: TaperStep[];
}

export interface SuggestionItem {
  name: string;
  type: string;
}

export interface MedicineHistoryEntry {
  date: string;
  medicines: Medicine[];
}

export interface PlanRecord {
  teethPosition: string;
  teethNumber: string;
  plan: string;
  record: string;
  recordDetail: string;
  date: string;
}

export interface PrescriptionData {
  chiefComplaints: string[];
  medicalHistory: string[];
  dentalHistory: string[];
  investigations: InvestigationItem[];
  onExamination: string[];
  vitals: Vitals;
  referral: Referral;
  /** The local anaesthetic given at this visit */
  anaesthetic?: Anaesthetic;
  specialNote: string;
  treatmentPlans: DiagnosisRecord[];
  medicines: Medicine[];
  medicineHistory: MedicineHistoryEntry[];
  suggestions: SuggestionItem[];
  teethDrawing: string;
  teethType: "Permanent" | "Primary";
  department: Record<string, boolean>;
  nextVisitDate: string;
  planRecords?: Record<number, PlanRecord[]>;
}

// ==================== DIAGNOSIS STATE TYPES ====================

export interface DiagnosisState {
  selected: Set<string>;
  conditions: Record<string, string[]>;
  notes: Record<string, string>;
  generalTags: string[];
  diagName: string;
  history: Set<string>[];
  future: Set<string>[];
}

// ==================== TREATMENT STATE TYPES ====================

export interface TreatmentItem {
  id: number;
  name: string;
  teeth: number[];
  qty: number;
  unitPrice: number;
  note?: string;
  status?: TreatmentStatus;
  statusNote?: string;
}

export interface VisitData {
  treatments: TreatmentItem[];
  createdAt: string;
}

export interface HealingData {
  days: number;
}

export type TimelineItem =
  | { type: "visit"; id: string; data: VisitData }
  | { type: "healing"; id: string; data: HealingData };

export interface TreatmentState {
  selected: Set<string>;
  timeline: TimelineItem[];
  nextVisitId: number;
  nextHealingId: number;
  nextTreatmentId: number;
  discountValue: number;
  discountType: "percent" | "amount";
  planNotes: string;
}

// ==================== PRESCRIPTION STATE ORCHESTRATOR ====================

export interface PrescriptionState {
  diagnosis: DiagnosisState;
  treatment: TreatmentState;
  medicines: Medicine[];
  suggestions: SuggestionItem[];
  medicineHistory: MedicineHistoryEntry[];
  chiefComplaints: string[];
  dentalHistory: string[];
  medicalHistory: string[];
  investigations: InvestigationItem[];
  teethDrawing: string;
  teethType: "Permanent" | "Primary";
  department: Record<string, boolean>;
  nextVisitDate: string;
}
