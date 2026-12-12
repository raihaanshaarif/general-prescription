/**
 * Safety checks on a prescription that are not interactions between two medicines: courses still
 * running from earlier visits, the paracetamol daily total, and the local anaesthetic dose.
 * No database or browser code here.
 */
import type { Medicine } from "@/lib/types";

const BANGLA_DIGITS = "০১২৩৪৫৬৭৮৯";
const latinDigits = (s: string) => s.replace(/[০-৯]/g, (d) => String(BANGLA_DIGITS.indexOf(d)));

/**
 * How many days a written duration lasts: "5 days", "৭ দিন", "2 weeks", "1 month".
 * "Continue" and the like count as 90 days. Null when it cannot be read.
 */
export function durationDays(text: string): number | null {
  const t = latinDigits(text).toLowerCase().trim();
  if (!t) return null;
  if (/contin|চলবে|long ?term|regular|নিয়মিত/.test(t)) return 90;
  const n = parseFloat((t.match(/\d+(\.\d+)?/) ?? [""])[0]);
  if (!Number.isFinite(n) || n <= 0) return null;
  if (/month|মাস/.test(t)) return Math.round(n * 30);
  if (/week|wk|সপ্তাহ/.test(t)) return Math.round(n * 7);
  if (/day|দিন|^\d+(\.\d+)?\s*d?$/.test(t)) return Math.round(n);
  return null;
}

/** A tapered medicine runs for the sum of its steps */
function courseDays(m: Medicine): number | null {
  const steps = m.taper?.length ? m.taper.map((s) => s.duration) : [m.duration];
  const days = steps.map((d) => durationDays(d ?? ""));
  if (days.some((d) => d === null)) return null;
  return (days as number[]).reduce((a, b) => a + b, 0);
}

const dayNumber = (key: string) => Math.floor(Date.parse(`${key.slice(0, 10)}T00:00:00Z`) / 86_400_000);

export type RunningCourse = { name: string; date: string; daysLeft: number; assumed: boolean };

/**
 * Medicines from earlier prescriptions that the patient should still be taking today.
 * A course with no readable duration is assumed to last 7 days.
 */
export function runningCourses(previous: { date: string; medicines: Medicine[] }[], today: string): RunningCourse[] {
  const now = dayNumber(today);
  const out = new Map<string, RunningCourse>();
  for (const p of previous) {
    const start = dayNumber(p.date);
    if (!Number.isFinite(start) || start > now) continue;
    for (const m of p.medicines ?? []) {
      const name = m.name?.trim();
      if (!name) continue;
      const days = courseDays(m);
      const daysLeft = start + (days ?? 7) - now;
      if (daysLeft <= 0) continue;
      const key = name.toLowerCase();
      const seen = out.get(key);
      if (!seen || seen.date < p.date) out.set(key, { name, date: p.date.slice(0, 10), daysLeft, assumed: days === null });
    }
  }
  return [...out.values()];
}

/** "1+0+1" -> 2 doses a day; "½+0+½" -> 1. Null when the dose is not written as a pattern. */
export function dosesPerDay(dose: string): number | null {
  const t = latinDigits(dose).replace(/½/g, "0.5").replace(/¼/g, "0.25").replace(/\s+/g, "");
  if (!/^[\d./]+(\+[\d./]+)+$/.test(t)) return null;
  let total = 0;
  for (const part of t.split("+")) {
    const [a, b] = part.split("/");
    const v = b ? parseFloat(a) / parseFloat(b) : parseFloat(a);
    if (!Number.isFinite(v)) return null;
    total += v;
  }
  return total;
}

/**
 * Milligrams of paracetamol in one tablet, suppository or 5 ml spoonful, from the strength as the
 * medicine database writes it. Null for drops, injections and anything unclear.
 */
export function paracetamolPerUnit(generic: string, strength: string, form: string): number | null {
  const parts = generic.split(/\s*\+\s*/);
  const at = parts.findIndex((p) => /^paracetamol/i.test(p.trim()));
  if (at < 0) return null;
  const strengths = strength.split(/\s*\+\s*/);
  const mine = (strengths.length === parts.length ? strengths[at] : strengths[0])?.trim() ?? "";
  const f = form.toLowerCase();
  if (/drop|inject|infusion|\biv\b/.test(f)) return null;
  const perSpoon = mine.match(/^(\d+(?:\.\d+)?)\s*mg\s*\/\s*5\s*ml/i);
  if (perSpoon) return /syrup|suspension|solution|liquid/.test(f) ? parseFloat(perSpoon[1]) : null;
  if (/\/\s*\d*\s*ml/i.test(mine)) return null;
  const solid = mine.match(/^(\d+(?:\.\d+)?)\s*(mg|g|gm)\b/i);
  if (!solid || !/tablet|caplet|suppositor|capsule/.test(f)) return null;
  return parseFloat(solid[1]) * (solid[2].toLowerCase() === "mg" ? 1 : 1000);
}

export type ParacetamolTotal = { mgPerDay: number; limit: number; perKg: number | null; names: string[]; estimated: boolean };

/**
 * The day's paracetamol across every product on the prescription, against the limit for this
 * patient. Adults: 4 g, or 60 mg/kg under 50 kg. Children under 12: 75 mg/kg, and only when the
 * weight is known. Null when nothing can be worked out or the total is within the limit.
 */
export function paracetamolOverLimit(
  items: { name: string; generic: string; strength: string; form: string; dose: string }[],
  patient: { ageYears: number | null; weightKg: number | null }
): ParacetamolTotal | null {
  let mgPerDay = 0;
  let estimated = false;
  const names: string[] = [];
  for (const it of items) {
    const unit = paracetamolPerUnit(it.generic, it.strength, it.form);
    const doses = dosesPerDay(it.dose);
    if (unit === null || doses === null) continue;
    mgPerDay += unit * doses;
    names.push(it.name);
    if (/syrup|suspension|solution|liquid/i.test(it.form)) estimated = true;
  }
  if (!names.length) return null;
  const { ageYears, weightKg } = patient;
  const child = ageYears !== null && ageYears < 12;
  if (child && !weightKg) return null;
  const limit = child ? Math.min(4000, 75 * weightKg!) : weightKg && weightKg < 50 ? 60 * weightKg : 4000;
  if (mgPerDay <= limit) return null;
  return { mgPerDay: Math.round(mgPerDay), limit: Math.round(limit), perKg: weightKg ? Math.round(mgPerDay / weightKg) : null, names, estimated };
}

/** "62", "62 kg", "৬২ কেজি" -> 62. Null when not a believable weight. */
export function weightKg(text: string): number | null {
  const n = parseFloat((latinDigits(text).match(/\d+(\.\d+)?/) ?? [""])[0]);
  return Number.isFinite(n) && n >= 2 && n <= 300 ? n : null;
}

// ---------------------------------------------------------------- Local anaesthetic

export interface Anaesthetic {
  agent: string;
  cartridges: string;
  /** Cartridge size in ml */
  volume: string;
  note: string;
}
export const EMPTY_ANAESTHETIC: Anaesthetic = { agent: "", cartridges: "", volume: "1.8", note: "" };
export const CARTRIDGE_VOLUMES = ["1.8", "2.2", "1.7"];

/**
 * Dental local anaesthetics: strength, the maximum recommended dose (per kg and absolute, from
 * standard dental references; the product leaflet is the authority), and adrenaline per ml.
 * `keys` are the names the interaction check knows them by.
 */
export const ANAESTHETICS: { name: string; mgPerMl: number; maxPerKg: number; maxMg: number; adrenalineMcgPerMl: number; keys: string[] }[] = [
  { name: "Lidocaine 2% with adrenaline 1:80,000", mgPerMl: 20, maxPerKg: 7, maxMg: 500, adrenalineMcgPerMl: 12.5, keys: ["lidocaine", "adrenaline"] },
  { name: "Lidocaine 2% with adrenaline 1:100,000", mgPerMl: 20, maxPerKg: 7, maxMg: 500, adrenalineMcgPerMl: 10, keys: ["lidocaine", "adrenaline"] },
  { name: "Lidocaine 2% with adrenaline 1:200,000", mgPerMl: 20, maxPerKg: 7, maxMg: 500, adrenalineMcgPerMl: 5, keys: ["lidocaine", "adrenaline"] },
  { name: "Lidocaine 2% plain", mgPerMl: 20, maxPerKg: 4.4, maxMg: 300, adrenalineMcgPerMl: 0, keys: ["lidocaine"] },
  { name: "Articaine 4% with adrenaline 1:100,000", mgPerMl: 40, maxPerKg: 7, maxMg: 500, adrenalineMcgPerMl: 10, keys: ["articaine", "adrenaline"] },
  { name: "Articaine 4% with adrenaline 1:200,000", mgPerMl: 40, maxPerKg: 7, maxMg: 500, adrenalineMcgPerMl: 5, keys: ["articaine", "adrenaline"] },
  { name: "Mepivacaine 3% plain", mgPerMl: 30, maxPerKg: 6.6, maxMg: 400, adrenalineMcgPerMl: 0, keys: ["mepivacaine"] },
  { name: "Mepivacaine 2% with adrenaline 1:100,000", mgPerMl: 20, maxPerKg: 6.6, maxMg: 400, adrenalineMcgPerMl: 10, keys: ["mepivacaine", "adrenaline"] },
  { name: "Prilocaine 3% with felypressin", mgPerMl: 30, maxPerKg: 6, maxMg: 400, adrenalineMcgPerMl: 0, keys: ["prilocaine"] },
  { name: "Bupivacaine 0.5% with adrenaline 1:200,000", mgPerMl: 5, maxPerKg: 2, maxMg: 90, adrenalineMcgPerMl: 5, keys: ["bupivacaine", "adrenaline"] },
];

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
export function normalizeAnaesthetic(raw: unknown): Anaesthetic {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const volume = text(o.volume, 5);
  return { agent: text(o.agent, 100), cartridges: text(o.cartridges, 10), volume: CARTRIDGE_VOLUMES.includes(volume) ? volume : "1.8", note: text(o.note, 500) };
}
export const hasAnaesthetic = (a: Anaesthetic) => Boolean(a.agent.trim());

export type AnaestheticDose = {
  /** Milligrams given, when the number of cartridges is entered */
  givenMg: number | null;
  givenPerKg: number | null;
  adrenalineMcg: number | null;
  /** The most cartridges of this size for this patient (absolute limit when the weight is unknown) */
  maxCartridges: number;
  maxMg: number;
  byWeight: boolean;
  over: boolean;
};

/** What was given against the maximum for this patient. Null for an agent not in the list. */
export function anaestheticDose(a: Anaesthetic, weight: number | null): AnaestheticDose | null {
  const agent = ANAESTHETICS.find((x) => x.name === a.agent);
  if (!agent) return null;
  const volume = parseFloat(a.volume) || 1.8;
  const perCartridge = agent.mgPerMl * volume;
  const maxMg = weight ? Math.min(agent.maxMg, agent.maxPerKg * weight) : agent.maxMg;
  const n = parseFloat(latinDigits(a.cartridges));
  const given = Number.isFinite(n) && n > 0 ? n : null;
  const givenMg = given === null ? null : Math.round(given * perCartridge * 10) / 10;
  return {
    givenMg,
    givenPerKg: givenMg !== null && weight ? Math.round((givenMg / weight) * 10) / 10 : null,
    adrenalineMcg: given === null || !agent.adrenalineMcgPerMl ? null : Math.round(given * volume * agent.adrenalineMcgPerMl * 10) / 10,
    maxCartridges: Math.floor((maxMg / perCartridge) * 10) / 10,
    maxMg: Math.round(maxMg),
    byWeight: Boolean(weight) && agent.maxPerKg * weight! < agent.maxMg,
    over: givenMg !== null && givenMg > maxMg,
  };
}

// ---------------------------------------------------------------- Sets suggested by this visit

const FILLER = new Set(["post", "pre", "kit", "advice", "set", "after", "care", "aftercare", "medicine", "medicines", "template", "for", "the", "and", "of", "with", "rx", "my", "standard", "usual", "instructions", "instruction", "op", "operative", "tooth", "teeth", "treatment", "surgical", "simple", "dental", "acute", "chronic", "severe", "mild", "patient", "permanent", "primary", "upper", "lower", "right", "left", "pain", "painful"]);
const tellingWords = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9ঀ-৿ ]+/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !FILLER.has(w));

/**
 * Saved sets whose name matches something recorded on this visit: a template called
 * "Post-Extraction Kit" is offered when the visit has "Surgical extraction". A set matches when
 * every telling word of its name appears in a treatment or diagnosis name, or the other way round,
 * or when the two share a long word ("Pulpitis medicines" and "Irreversible pulpitis").
 */
export function matchingTemplates<T extends { name: string }>(templates: T[], visitNames: string[]): { template: T; because: string }[] {
  const names = [...new Set(visitNames.map((n) => n.trim()).filter(Boolean))].map((n) => ({ n, words: tellingWords(n) })).filter((x) => x.words.length);
  const out: { template: T; because: string }[] = [];
  for (const template of templates) {
    const words = tellingWords(template.name);
    if (!words.length) continue;
    const same = (a: string, b: string) => a === b || a.startsWith(b) || b.startsWith(a);
    const hit = names.find((x) => words.every((w) => x.words.some((v) => same(v, w))) || x.words.every((w) => words.some((v) => same(v, w))) || words.some((w) => w.length >= 6 && x.words.includes(w)));
    if (hit) out.push({ template, because: hit.n });
  }
  return out;
}
