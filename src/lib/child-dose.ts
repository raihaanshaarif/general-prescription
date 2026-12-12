/**
 * Works out a child's dose from the weight and the mg/kg figure the doctor types.
 * It holds no dose data of its own: the doctor supplies the mg/kg.
 */

/** Strength read from a medicine's name: "Napa 120mg/5ml Suspension" → 24 mg per ml. */
export function strengthOf(name: string): { mgPerMl: number } | { mgPerUnit: number } | null {
  const liquid = name.match(/(\d+(?:\.\d+)?)\s*mg\s*\/\s*(\d+(?:\.\d+)?)\s*ml/i);
  if (liquid && Number(liquid[2]) > 0) return { mgPerMl: Number(liquid[1]) / Number(liquid[2]) };
  const solid = name.match(/(\d+(?:\.\d+)?)\s*mg\b/i);
  if (solid && Number(solid[1]) > 0) return { mgPerUnit: Number(solid[1]) };
  return null;
}

export interface ChildDose {
  /** mg in one dose, rounded to a whole mg. */
  mgPerDose: number;
  /** ml in one dose for a liquid, rounded to the nearest 0.5 ml. */
  ml: number | null;
}

export function childDose(input: {
  kg: number;
  mgPerKg: number;
  /** Whether the mg/kg figure is for one dose or for the whole day. */
  basis: "dose" | "day";
  timesPerDay: number;
  name: string;
}): ChildDose | null {
  const { kg, mgPerKg, basis, timesPerDay } = input;
  if (!(kg > 0) || !(mgPerKg > 0) || !(timesPerDay >= 1)) return null;
  const mg = basis === "day" ? (kg * mgPerKg) / timesPerDay : kg * mgPerKg;
  const strength = strengthOf(input.name);
  const ml = strength && "mgPerMl" in strength ? Math.round((mg / strength.mgPerMl) * 2) / 2 : null;
  return { mgPerDose: Math.round(mg), ml: ml !== null && ml > 0 ? ml : null };
}

/** The dose as it is written on the prescription. */
export function childDoseText(dose: ChildDose, timesPerDay: number, language: "en" | "bn"): string {
  const amount = dose.ml !== null ? dose.ml : dose.mgPerDose;
  if (language === "bn") return `${amount} ${dose.ml !== null ? "মি.লি." : "মি.গ্রা."} দিনে ${timesPerDay} বার`;
  return `${amount} ${dose.ml !== null ? "ml" : "mg"} × ${timesPerDay} times daily`;
}
