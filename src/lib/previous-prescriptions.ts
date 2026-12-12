import type { Medicine, SuggestionItem } from "./types";

/** One earlier prescription of the patient, as shown in the Previous prescriptions panel */
export interface PreviousPrescription {
  appointmentId: number;
  /** YYYY-MM-DD */
  date: string;
  visitType: string;
  doctor: string;
  complaints: string[];
  diagnosis: string[];
  medicines: Medicine[];
  advice: SuggestionItem[];
}
