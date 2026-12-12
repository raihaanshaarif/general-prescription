/**
 * Drug interaction checking. No database or browser code here: the server builds the lists once
 * (drug-interactions-server.ts), the browser downloads them, and check() runs on every change to
 * a prescription without asking the server anything.
 *
 * Two layers:
 *  - reviewed rules between groups of medicines ("NSAID + anticoagulant"), with a severity;
 *  - softer notes where the medicine database's own interaction text for one medicine names the other.
 * Plus the same ingredient or class prescribed twice, and the patient's recorded drug allergies.
 */

export type Severity = "serious" | "caution";

/** What the browser downloads. Medicines are identified by a short key (see drugKey). */
export type InteractionBundle = {
  v: string;
  /** drug key -> the groups it belongs to */
  groups: Record<string, string[]>;
  groupNames: Record<string, string>;
  /** [group A, group B, severity, effect, action] */
  rules: [string, string, Severity, string, string][];
  /** drug key -> keys of the medicines its interaction text names */
  mentions: Record<string, string[]>;
  /** [condition, words that recognise it, group, severity, effect, action] */
  conditions?: [string, string[], string, Severity, string, string][];
};

/**
 * Conditions that follow from the patient's age, worded so the condition rules can match them.
 * A recorded medical history is passed to check() alongside these, as written.
 */
export function ageConditions(ageYears: number | null): string[] {
  if (ageYears === null || !Number.isFinite(ageYears)) return [];
  const out: string[] = [];
  if (ageYears < 12) out.push("Child under 12");
  if (ageYears < 16) out.push("Child under 16");
  if (ageYears < 18) out.push("Under 18");
  if (ageYears >= 65) out.push("Age 65 or over");
  return out;
}

/** Words that start many names without saying which medicine it is: the next word is needed too */
const LEADING = new Set(["sodium", "calcium", "potassium", "magnesium", "zinc", "ferrous", "ferric", "vitamin", "insulin", "human", "elemental", "iron", "methyl", "heavy", "light", "liquid", "oral", "anhydrous"]);

/** Other spellings used in interaction text and by doctors, mapped to the key used here */
export const SYNONYMS: Record<string, string> = {
  ciclosporin: "cyclosporine",
  cyclosporin: "cyclosporine",
  ciclosporine: "cyclosporine",
  furosemide: "frusemide",
  rifampin: "rifampicin",
  acetaminophen: "paracetamol",
  phenobarbital: "phenobarbitone",
  phenobarb: "phenobarbitone",
  lignocaine: "lidocaine",
  epinephrine: "adrenaline",
  sulfamethoxazole: "sulphamethoxazole",
  "co-trimoxazole": "sulphamethoxazole",
  cotrimoxazole: "sulphamethoxazole",
  thyroxine: "levothyroxine",
  busulfan: "busulphan",
  valproate: "sodium valproate",
  valproic: "sodium valproate",
  fluorouracil: "5-fluorouracil",
  "5-fu": "5-fluorouracil",
  glyburide: "glibenclamide",
  aciclovir: "acyclovir",
  torsemide: "torasemide",
  nitroglycerin: "glyceryl",
  gtn: "glyceryl",
  heparins: "heparin",
};

/**
 * The short name a medicine is known by here: "Diclofenac Sodium" and "Diclofenac Potassium" are
 * both "diclofenac". Strength, salt and anything in brackets is dropped.
 */
export function drugKey(ingredient: string): string {
  const words = ingredient
    .toLowerCase()
    .replace(/\([^)]*\)?/g, " ")
    .replace(/[^a-z0-9\- ]+/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return "";
  const key = LEADING.has(words[0]) && words[1] ? `${words[0]} ${words[1]}` : words[0];
  return SYNONYMS[key] ?? key;
}

/** "Paracetamol + Caffeine" -> its ingredients */
export const ingredientsOf = (generic: string) =>
  generic
    .split(/\s*\+\s*/)
    .map((s) => s.trim())
    .filter(Boolean);

/** Forms that act where they are put (skin, eye, ear, nose, mouth rinse): too little is absorbed to interact */
const LOCAL_FORM = /cream|ointment|lotion|shampoo|eye|ear\b|e\/e|ophthalmic|nasal|topical|mouth ?wash|gargle|scalp|vagina|pessary|hand |bar\b|soap|inhal|nebuli|dialysis|irrigation|intravitreal|oral paste|paint|serum|dusting/i;
/** The medicine database often says it in the generic name instead: "Ketotifen Eye prep", "Naproxen 10% Topical" */
const LOCAL_NAME = /topical|eye prep|eye drop|e\/e|ear prep|ear drop|nasal|vag(inal)? prep|rectal prep|mouth prep|gargle|inhal|shampoo|dressing/i;
export const isLocalForm = (form: string, generic = "") => {
  const f = form.toLowerCase().trim();
  if (f === "oral gel" || /oral gel/i.test(generic)) return false; // miconazole oral gel is swallowed and absorbed
  if (LOCAL_NAME.test(generic)) return true;
  if (!f) return false;
  if (LOCAL_FORM.test(f)) return true;
  // A gel is put on the skin, but a "soft gel capsule" is swallowed
  return /\bgel\b/.test(f) && !/capsule|oral/.test(f);
};

/** A medicine ready to check: which ingredients it holds, and whether it only acts locally */
export type CheckedMedicine = { name: string; keys: string[]; local: boolean };

/** Looks a written medicine name up in the medicine database (exact name) */
export type MedicineLookup = (nameLower: string) => { genericName: string; dosageForm: string; strength?: string } | undefined;

/**
 * Finds written names in the medicine database. An exact name first. Failing that, every medicine
 * whose name starts with what was written ("Napa 500" for "Napa 500mg Tablet"): a clinic's own
 * medicine list rarely spells a brand exactly as the database does. Such a name can stand for
 * several products, so only the ingredients they all share are taken.
 */
export function makeLookup(entries: { fullName: string; genericName: string; dosageForm: string; strength?: string }[]): MedicineLookup {
  const exact = new Map<string, { genericName: string; dosageForm: string; strength?: string }>();
  for (const e of entries) exact.set(e.fullName.toLowerCase(), e);
  const names = [...exact.keys()].sort();
  return (written) => {
    const hit = exact.get(written);
    if (hit) return hit;
    if (written.length < 4) return undefined;
    // First name not before what was written (the list is sorted)
    let lo = 0;
    let hi = names.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (names[mid] < written) lo = mid + 1;
      else hi = mid;
    }
    // One bare word must be the whole brand word: "napa" is not "napadol"
    const bare = !/[\s\d]/.test(written);
    const found: { genericName: string; dosageForm: string }[] = [];
    for (let i = lo; i < names.length && found.length < 300 && names[i].startsWith(written); i++) {
      if (bare && /[a-z0-9]/.test(names[i][written.length] ?? "")) continue;
      found.push(exact.get(names[i])!);
    }
    if (!found.length) return undefined;
    let shared = ingredientsOf(found[0].genericName).map(drugKey).filter(Boolean);
    for (const f of found.slice(1)) {
      const keys = new Set(ingredientsOf(f.genericName).map(drugKey));
      shared = shared.filter((k) => keys.has(k));
    }
    if (!shared.length) return undefined;
    // Local only when every product it could be is local
    const allLocal = found.every((f) => isLocalForm(f.dosageForm, f.genericName));
    return { genericName: shared.join(" + "), dosageForm: allLocal ? found[0].dosageForm || "cream" : "" };
  };
}

/** "Tab.", "Cap." and the like, written before a name */
const WRITTEN_FORM = /^(tab|tablet|cap|capsule|syp|syr|syrup|inj|injection|susp|suspension|supp|oint|drop|drops)\b\.?\s+/i;

/**
 * Works out what a written line contains. A name picked from the medicine database is matched
 * exactly; anything typed by hand is searched for medicine names the lists know ("Tab. Ibuprofen 400").
 */
export function resolveMedicine(name: string, bundle: InteractionBundle, lookup?: MedicineLookup): CheckedMedicine {
  const clean = name.trim();
  const lower = clean.toLowerCase().replace(/\s+/g, " ");
  const found = lookup?.(lower) ?? (WRITTEN_FORM.test(lower) ? lookup?.(lower.replace(WRITTEN_FORM, "")) : undefined);
  if (found) return { name: clean, keys: unique(ingredientsOf(found.genericName).map(drugKey).filter(Boolean)), local: isLocalForm(found.dosageForm, found.genericName) };
  const words = clean.toLowerCase().replace(/[^a-z0-9\- ]+/g, " ").split(/\s+/).filter(Boolean);
  const keys: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const two = words[i + 1] ? `${words[i]} ${words[i + 1]}` : "";
    for (const candidate of [two, words[i]]) {
      const key = candidate && (SYNONYMS[candidate] ?? candidate);
      if (key && (bundle.groups[key] || bundle.mentions[key])) keys.push(key);
    }
  }
  return { name: clean, keys: unique(keys), local: /cream|ointment|gel\b|eye|ear drop|lotion|mouth ?wash/i.test(clean) && !/oral gel/i.test(clean) };
}

const unique = <T,>(list: T[]) => [...new Set(list)];

export type Alert = {
  level: "allergy" | Severity | "note";
  kind: "allergy" | "rule" | "duplicate" | "mention" | "condition" | "dose";
  /** The two things involved, as written: medicine names, or a medicine and "Allergy: X" */
  a: string;
  b: string;
  title: string;
  effect: string;
  action: string;
  /** For a mention: the two drug keys, to fetch the quoted sentence */
  quote?: { of: string; about: string };
};

/** Groups where an allergy to one member means avoiding the others */
const ALLERGY_CLASSES = ["PENICILLIN", "CEPHALOSPORIN", "CARBAPENEM", "NSAID", "MACROLIDE", "FLUOROQUINOLONE", "TETRACYCLINE", "COTRIMOXAZOLE", "AZOLE", "NITROIMIDAZOLE", "LOCAL_ANAESTHETIC", "OPIOID", "AMINOGLYCOSIDE"];
/** Allergy to the first: use the second with care (cross-reaction is possible but not the rule) */
const CROSS_ALLERGY: [string, string][] = [
  ["PENICILLIN", "CEPHALOSPORIN"],
  ["CEPHALOSPORIN", "PENICILLIN"],
  ["PENICILLIN", "CARBAPENEM"],
];
/** What doctors write for a class allergy */
const ALLERGY_WORDS: [RegExp, string][] = [
  [/penicillin/i, "PENICILLIN"],
  [/cephalosporin/i, "CEPHALOSPORIN"],
  [/sul(f|ph)a|sul(f|ph)onamide|septrin|co-?trimoxazole/i, "COTRIMOXAZOLE"],
  [/nsaid|non-?steroidal|pain ?killer/i, "NSAID"],
  [/macrolide/i, "MACROLIDE"],
  [/quinolone/i, "FLUOROQUINOLONE"],
  [/tetracycline/i, "TETRACYCLINE"],
  [/local an(a)?esthetic|lignocaine|lidocaine/i, "LOCAL_ANAESTHETIC"],
  [/opioid|opiate/i, "OPIOID"],
];

const SEVERITY_ORDER = { allergy: 0, serious: 1, caution: 2, note: 3 } as const;

/**
 * Checks a prescription.
 * @param prescribed  the medicines being written now
 * @param current     medicines the patient already takes (checked against the new ones, never against each other)
 * @param allergies   the patient's recorded drug allergies, as written
 */
export function check(
  bundle: InteractionBundle,
  prescribed: CheckedMedicine[],
  current: CheckedMedicine[] = [],
  allergies: string[] = [],
  lookup?: MedicineLookup,
  /** The patient's medical history as written, plus "Pregnant", "Breastfeeding" and ageConditions() */
  conditions: string[] = []
): { alerts: Alert[]; unchecked: string[] } {
  const ruleOf = new Map<string, [string, string, Severity, string, string]>();
  for (const r of bundle.rules) {
    ruleOf.set(`${r[0]}|${r[1]}`, r);
    ruleOf.set(`${r[1]}|${r[0]}`, r);
  }
  const groupsOf = (key: string) => bundle.groups[key] ?? [];
  const nameOf = (group: string) => bundle.groupNames[group] ?? group;
  const alerts: Alert[] = [];
  const seen = new Set<string>();
  const add = (id: string, alert: Alert) => {
    if (seen.has(id)) return;
    seen.add(id);
    alerts.push(alert);
  };

  // ---- Allergies: every prescribed medicine, creams and drops included
  for (const written of allergies.map((a) => a.trim()).filter(Boolean)) {
    const res = resolveMedicine(written, bundle, lookup);
    const allergyGroups = new Set<string>(res.keys.flatMap(groupsOf).filter((g) => ALLERGY_CLASSES.includes(g)));
    for (const [pattern, group] of ALLERGY_WORDS) if (pattern.test(written)) allergyGroups.add(group);
    // Aspirin allergy and NSAID allergy go together
    if (res.keys.includes("aspirin") || /aspirin/i.test(written)) allergyGroups.add("NSAID");
    for (const med of prescribed) {
      const sameDrug = med.keys.find((k) => res.keys.includes(k));
      const medGroups = new Set(med.keys.flatMap(groupsOf));
      const sameClass = [...allergyGroups].find((g) => medGroups.has(g));
      const aspirinForNsaidAllergy = allergyGroups.has("NSAID") && med.keys.includes("aspirin");
      const cross = CROSS_ALLERGY.find(([from, to]) => allergyGroups.has(from) && medGroups.has(to));
      if (sameDrug)
        add(`allergy|${med.name}|${written}`, { level: "allergy", kind: "allergy", a: med.name, b: `Allergy: ${written}`, title: "Recorded allergy", effect: `The patient is recorded as allergic to ${written}.`, action: "Do not prescribe. Choose a medicine from a different class." });
      else if (sameClass || aspirinForNsaidAllergy)
        add(`allergy|${med.name}|${written}`, { level: "allergy", kind: "allergy", a: med.name, b: `Allergy: ${written}`, title: "Same class as a recorded allergy", effect: `The patient is recorded as allergic to ${written}, and this medicine is in the same class (${nameOf(sameClass ?? "NSAID")}).`, action: "Do not prescribe unless the allergy has been ruled out. Choose a medicine from a different class." });
      else if (cross)
        add(`allergy|${med.name}|${written}`, { level: "caution", kind: "allergy", a: med.name, b: `Allergy: ${written}`, title: "Possible cross-reaction with a recorded allergy", effect: `The patient is recorded as allergic to ${written}. A small number of such patients also react to ${nameOf(cross[1])}.`, action: "Avoid if the earlier reaction was severe (anaphylaxis, swelling, widespread rash). Otherwise use with care." });
    }
  }

  // ---- Conditions: a medicine group that needs care in this patient
  const written = [...new Set(conditions.map((c) => c.trim()).filter(Boolean))];
  for (const [condition, words, group, severity, effect, action] of bundle.conditions ?? []) {
    const because = written.find((c) => words.some((w) => new RegExp(`(^|[^a-z])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i").test(c)));
    if (!because) continue;
    for (const med of prescribed) {
      if (med.local || !med.keys.some((k) => groupsOf(k).includes(group))) continue;
      add(`condition|${med.name}|${condition}|${group}`, { level: severity, kind: "condition", a: med.name, b: because, title: `${nameOf(group)} in ${condition.toLowerCase()}`, effect, action });
    }
  }

  // ---- Pairs: every new medicine against every other new one and against what the patient already takes
  const rx = prescribed.map((m) => ({ ...m, isNew: true }));
  const all = [...rx, ...current.map((m) => ({ ...m, isNew: false }))];
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const x = all[i];
      const y = all[j];
      if (!x.isNew && !y.isNew) continue; // not this prescription's business
      if (x.local || y.local) continue;
      const pair = `${x.name}|${y.name}`;
      let ruled = false;
      for (const kx of x.keys) {
        for (const ky of y.keys) {
          for (const gx of groupsOf(kx)) {
            for (const gy of groupsOf(ky)) {
              const rule = ruleOf.get(`${gx}|${gy}`);
              if (!rule) continue;
              ruled = true;
              add(`rule|${pair}|${rule[0]}|${rule[1]}`, {
                level: rule[2],
                kind: "rule",
                a: x.name,
                b: y.name,
                title: rule[0] === rule[1] ? `Two of the same kind: ${nameOf(rule[0])}` : `${nameOf(gx)} with ${nameOf(gy)}`,
                effect: rule[3],
                action: rule[4],
              });
            }
          }
        }
      }
      const shared = x.keys.find((k) => y.keys.includes(k));
      if (shared && !ruled)
        add(`dup|${pair}`, { level: "caution", kind: "duplicate", a: x.name, b: y.name, title: "The same ingredient twice", effect: `Both contain ${shared}.`, action: y.isNew ? "Keep one, or check the total daily dose." : "The patient already takes this. Check the total daily dose." });
      if (!ruled && !shared) {
        for (const kx of x.keys) {
          for (const ky of y.keys) {
            const of = bundle.mentions[kx]?.includes(ky) ? kx : bundle.mentions[ky]?.includes(kx) ? ky : null;
            if (!of) continue;
            const about = of === kx ? ky : kx;
            add(`mention|${pair}`, { level: "note", kind: "mention", a: x.name, b: y.name, title: "Mentioned in the medicine database", effect: `The interaction notes for ${of} name ${about}.`, action: "Not a reviewed alert. Read the note and decide.", quote: { of, about } });
          }
        }
      }
    }
  }

  alerts.sort((p, q) => SEVERITY_ORDER[p.level] - SEVERITY_ORDER[q.level]);
  // A line nothing is known about is said so: silence must never be read as "safe"
  const unchecked = prescribed.filter((m) => m.keys.length === 0).map((m) => m.name);
  return { alerts, unchecked };
}

/** The sentences of a medicine's interaction text that name another medicine */
export function sentencesNaming(text: string, aboutKey: string): string[] {
  const names = [aboutKey, ...Object.entries(SYNONYMS).filter(([, key]) => key === aboutKey).map(([word]) => word)];
  return text
    .split(/(?<=[.;])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s && names.some((n) => new RegExp(`(^|[^a-z])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i").test(s)))
    .slice(0, 3);
}

/** Drug keys named in a piece of interaction text, out of the keys the medicine database knows */
export function keysNamedIn(text: string, known: Set<string>, self: string): string[] {
  const words = text.toLowerCase().replace(/[^a-z0-9\- ]+/g, " ").split(/\s+/).filter(Boolean);
  const out = new Set<string>();
  for (let i = 0; i < words.length; i++) {
    const one = words[i].replace(/s$/, "");
    for (const candidate of [words[i + 1] ? `${words[i]} ${words[i + 1]}` : "", words[i], one]) {
      const key = candidate && (SYNONYMS[candidate] ?? candidate);
      if (key && key !== self && known.has(key)) out.add(key);
    }
  }
  return [...out];
}
