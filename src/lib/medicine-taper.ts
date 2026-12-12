/**
 * Tapering doses: a medicine's own dose/duration is the first step, and
 * `taper` holds the steps that follow (e.g. 1+1+1 for 3 days, then 1+0+1
 * for 3 days, then 0+0+1 for 3 days).
 */

export interface TaperStep {
  dose: string;
  duration: string;
}

interface WithTaper {
  dose: string;
  duration: string;
  taper?: TaperStep[];
}

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
const BANGLA = /[ঀ-৿]/;

export function toBanglaDigits(s: string): string {
  return s.replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]);
}

function fromBanglaDigits(s: string): string {
  return s.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
}

/** All steps including the first; empty for a medicine with no dose or duration. */
export function taperSteps(med: WithTaper): TaperStep[] {
  const first = { dose: med.dose ?? "", duration: med.duration ?? "" };
  const rest = (med.taper ?? []).filter((s) => s.dose.trim() || s.duration.trim());
  return [first, ...rest];
}

export function isTapered(med: WithTaper): boolean {
  return (med.taper ?? []).some((s) => s.dose.trim() || s.duration.trim());
}

/** True when the steps' durations are written in Bangla, so numbers should print in Bangla too. */
export function usesBangla(med: WithTaper): boolean {
  return taperSteps(med).some((s) => BANGLA.test(s.duration));
}

/**
 * Total length of a tapered course, e.g. "৯ দিন" or "9 days".
 * Returns "" unless every step's duration is a plain number of days.
 */
export function taperTotal(med: WithTaper): string {
  let total = 0;
  for (const step of taperSteps(med)) {
    const m = fromBanglaDigits(step.duration.trim()).match(/^(\d+)\s*(days?|দিন)$/i);
    if (!m) return "";
    total += Number(m[1]);
  }
  return usesBangla(med) ? `${toBanglaDigits(String(total))} দিন` : `${total} days`;
}

/** One-line summary for lists, e.g. "1+1+1 (3 days) → 1+0+1 (3 days)". */
export function formatTaperSummary(med: WithTaper): string {
  return taperSteps(med)
    .map((s) => [s.dose.trim(), s.duration.trim() && `(${s.duration.trim()})`].filter(Boolean).join(" "))
    .join(" → ");
}
