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

export interface PrescriptionData {
  chiefComplaints: string[];
  medicalHistory: string[];
  investigations: InvestigationItem[];
  onExamination: string[];
  diagnosis: string[];
  vitals: Vitals;
  referral: Referral;
  /** The local anaesthetic given at this visit */
  anaesthetic?: Anaesthetic;
  specialNote: string;
  medicines: Medicine[];
  medicineHistory: MedicineHistoryEntry[];
  suggestions: SuggestionItem[];
  department: Record<string, boolean>;
  nextVisitDate: string;
}
