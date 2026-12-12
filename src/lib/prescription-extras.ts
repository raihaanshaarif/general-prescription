/**
 * On-examination findings, vitals, referral and special note on a prescription.
 */

export interface Vitals {
  bp: string;
  pulse: string;
  temperature: string;
  bloodSugar: string;
  weight: string;
  height: string;
  spo2: string;
  respRate: string;
}

export interface Referral {
  to: string;
  specialty: string;
  reason: string;
}

export const EMPTY_VITALS: Vitals = { bp: "", pulse: "", temperature: "", bloodSugar: "", weight: "", height: "", spo2: "", respRate: "" };
export const EMPTY_REFERRAL: Referral = { to: "", specialty: "", reason: "" };

export const VITAL_FIELDS: { key: keyof Vitals; label: string; unit: string; placeholder: string }[] = [
  { key: "bp", label: "BP", unit: "mmHg", placeholder: "120/80" },
  { key: "pulse", label: "Pulse", unit: "bpm", placeholder: "72" },
  { key: "temperature", label: "Temp", unit: "°F", placeholder: "98.6" },
  { key: "bloodSugar", label: "Blood sugar (RBS)", unit: "mmol/L", placeholder: "6.5" },
  { key: "weight", label: "Weight", unit: "kg", placeholder: "60" },
  { key: "height", label: "Height", unit: "cm", placeholder: "165" },
  { key: "spo2", label: "SpO2", unit: "%", placeholder: "98" },
  { key: "respRate", label: "Resp. rate", unit: "/min", placeholder: "16" },
];

/** BMI from weight (kg) and height (cm), with the usual adult band. Null when either is missing or unlikely. */
export function bmi(weight: string, height: string): { value: string; label: string } | null {
  const kg = Number(weight.trim());
  const cm = Number(height.trim());
  if (!(kg > 0) || !(cm >= 30 && cm <= 250)) return null;
  const n = kg / (cm / 100) ** 2;
  const label = n < 18.5 ? "underweight" : n < 25 ? "normal" : n < 30 ? "overweight" : "obese";
  return { value: n.toFixed(1), label };
}

export const REFERRAL_SPECIALTIES = [
  "Medicine",
  "Cardiology",
  "Endocrinology",
  "Gastroenterology",
  "Nephrology",
  "Neurology",
  "Respiratory Medicine",
  "General Surgery",
  "Orthopaedics",
  "Gynaecology & Obstetrics",
  "Paediatrics",
  "ENT",
  "Ophthalmology",
  "Dermatology",
  "Psychiatry",
  "Dentistry",
];

// Common findings offered as suggestions; any text can be typed instead.
export const ON_EXAMINATION_OPTIONS = [
  "Anaemia: absent",
  "Anaemia: present",
  "Jaundice: absent",
  "Jaundice: present",
  "Oedema: absent",
  "Oedema: present",
  "Cyanosis: absent",
  "Dehydration: present",
  "Lymphadenopathy",
  "Chest: clear",
  "Crepitations",
  "Wheeze",
  "Heart: S1 + S2 normal",
  "Murmur",
  "Abdomen: soft, non-tender",
  "Tenderness in epigastrium",
  "Hepatomegaly",
  "Splenomegaly",
  "Throat: congested",
  "Tonsils: enlarged",
];

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export function normalizeVitals(raw: unknown): Vitals {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  return {
    bp: str(o.bp, 20),
    pulse: str(o.pulse, 20),
    temperature: str(o.temperature, 20),
    bloodSugar: str(o.bloodSugar, 20),
    weight: str(o.weight, 20),
    height: str(o.height, 20),
    spo2: str(o.spo2, 20),
    respRate: str(o.respRate, 20),
  };
}

export function normalizeReferral(raw: unknown): Referral {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  return { to: str(o.to, 200), specialty: str(o.specialty, 100), reason: str(o.reason, 1000) };
}

export function normalizeStringList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((v): v is string => typeof v === "string")
    .map((v) => v.trim().slice(0, 300))
    .filter(Boolean)
    // Each entry once, ignoring case
    .filter((v, i, all) => all.findIndex((x) => x.toLowerCase() === v.toLowerCase()) === i);
}

export function hasVitals(v: Vitals): boolean {
  return Object.values(v).some((x) => x.trim() !== "");
}

export function hasReferral(r: Referral): boolean {
  return Boolean(r.to.trim() || r.specialty.trim() || r.reason.trim());
}

/** "Dr. Karim, Dhaka Medical College (Cardiology)", or just the specialty. */
export function formatReferralTarget(r: Referral): string {
  const to = r.to.trim();
  const specialty = r.specialty.trim();
  if (to && specialty) return `${to} (${specialty})`;
  return to || specialty;
}

/** Older prescriptions stored just "Before"/"After"; print those as "After Meal". */
export function formatMeal(meal: string): string {
  const m = meal.trim();
  return /^(before|after)$/i.test(m) ? `${m} Meal` : m;
}

/** Short warning for a vital outside the usual adult range ("high", "low", "fever"), or "". */
export function vitalFlag(key: keyof Vitals, value: string): string {
  const v = value.trim();
  if (!v) return "";
  if (key === "bp") {
    const m = v.match(/^(\d{2,3})\s*\/\s*(\d{2,3})$/);
    if (!m) return "";
    const sys = Number(m[1]);
    const dia = Number(m[2]);
    if (sys >= 140 || dia >= 90) return "high";
    if (sys < 90 || dia < 60) return "low";
    return "";
  }
  const n = Number(v);
  if (!Number.isFinite(n)) return "";
  if (key === "pulse") return n > 100 ? "high" : n < 60 ? "low" : "";
  if (key === "temperature") return n >= 99.5 ? "fever" : "";
  if (key === "bloodSugar") return n > 7.8 ? "high" : n < 3.9 ? "low" : "";
  if (key === "spo2") return n < 94 ? "low" : "";
  return "";
}
