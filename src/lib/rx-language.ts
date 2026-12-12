/**
 * The language a doctor writes medicine lines and advice in. Each doctor picks one (English by
 * default); the prescription editor then offers only the dose, meal, duration and advice items
 * of that language, so nobody scrolls past the other set. Prescriptions keep the words they were
 * written with, so changing the setting later doesn't change old ones.
 *
 * No database access here, so client components can import it.
 */
export type RxLanguage = "en" | "bn";

export const RX_LANGUAGES: { value: RxLanguage; label: string }[] = [
  { value: "en", label: "English" },
];

export const DEFAULT_RX_LANGUAGE: RxLanguage = "en";

/** Lists that are kept in both languages, one set each. */
export const LANGUAGE_LISTS = ["medicine-dosages", "medicine-meals", "medicine-durations", "suggestions"];

// Prescriptions are English only for now; "bn" stays in the type for rows written before.
export const isRxLanguage = (v: unknown): v is RxLanguage => v === "en";

const BANGLA = /[ঀ-৿]/;

/** "খাবার পরে" is Bangla; "After Meal" or "1+0+1" is English. */
export function languageOf(text: string): RxLanguage {
  return BANGLA.test(text) ? "bn" : "en";
}

/** Meal timing pre-filled for a new medicine. */
export function defaultMeal(language: RxLanguage): string {
  return language === "bn" ? "খাবার পরে" : "After Meal";
}

const BANGLA_DIGITS = "০১২৩৪৫৬৭৮৯";

/**
 * Durations in time order: once, then days, weeks, months, then "continue"; anything else
 * after the ones that read as a time. Works for both languages.
 */
export function durationOrder(text: string): number {
  const t = text.trim().toLowerCase().replace(/[০-৯]/g, (d) => String(BANGLA_DIGITS.indexOf(d)));
  if (/^(once|একবার)$/.test(t)) return 0;
  if (/^(continue|চলবে)/.test(t)) return 100000;
  const m = t.match(/^(\d+(?:\.\d+)?)\s*(day|days|দিন|week|weeks|সপ্তাহ|month|months|মাস|year|years|বছর)/);
  if (!m) return 50000;
  const n = Number(m[1]);
  const unit = m[2];
  if (/day|দিন/.test(unit)) return n;
  if (/week|সপ্তাহ/.test(unit)) return n * 7;
  if (/month|মাস/.test(unit)) return n * 30;
  return n * 365;
}

/** "1+0+1" → "১+০+১". Bangla doses and durations are written with Bangla digits. */
export function toBanglaDigits(text: string): string {
  return text.replace(/[0-9]/g, (d) => BANGLA_DIGITS[Number(d)]);
}
