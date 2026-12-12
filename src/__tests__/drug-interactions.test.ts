import { readFileSync } from "fs";
import { join } from "path";
import { CsvReader } from "@/lib/csv-stream";
import { ageConditions, check, drugKey, isLocalForm, keysNamedIn, makeLookup, resolveMedicine, sentencesNaming, type InteractionBundle, type MedicineLookup, type Severity } from "@/lib/drug-interactions";

/** The lists that ship with the app, read the way the server does */
function shippedBundle(mentions: Record<string, string[]> = {}): InteractionBundle {
  const rows = (file: string) => {
    const r = new CsvReader();
    const all = [...r.feed(readFileSync(join(process.cwd(), "docs/drug-interactions", file), "utf8")), ...r.end()];
    return all.slice(1).map((row) => Object.fromEntries(all[0].map((h, i) => [h, row[i] ?? ""])));
  };
  const groups: Record<string, string[]> = {};
  const groupNames: Record<string, string> = {};
  for (const m of rows("drug-classes.csv")) {
    groupNames[m.group] = m.group_name;
    const key = drugKey(m.ingredient);
    if (!(groups[key] ??= []).includes(m.group)) groups[key].push(m.group);
  }
  return {
    v: "test",
    groups,
    groupNames,
    rules: rows("interaction-rules.csv").map((r) => [r.group_a, r.group_b, r.severity as Severity, r.effect, r.action]),
    mentions,
    conditions: rows("condition-rules.csv").map((r) => [r.condition, r.keywords.split("|"), r.group, r.severity as Severity, r.effect, r.action]),
  };
}

const DB: Record<string, { genericName: string; dosageForm: string }> = {
  "napa 500 mg tablet": { genericName: "Paracetamol", dosageForm: "Tablet" },
  "napa extra tablet": { genericName: "Paracetamol + Caffeine", dosageForm: "Tablet" },
  "profen 400 mg tablet": { genericName: "Ibuprofen", dosageForm: "Tablet" },
  "rolac 10 mg tablet": { genericName: "Ketorolac Tromethamine", dosageForm: "Tablet" },
  "voltalin gel": { genericName: "Diclofenac Diethylamine", dosageForm: "Gel" },
  "warin 5 mg tablet": { genericName: "Warfarin Sodium", dosageForm: "Tablet" },
  "flagyl 400 mg tablet": { genericName: "Metronidazole", dosageForm: "Tablet" },
  "moxacil 500 mg capsule": { genericName: "Amoxicillin", dosageForm: "Capsule" },
  "moxaclav 625 mg tablet": { genericName: "Amoxicillin + Clavulanic Acid", dosageForm: "Tablet" },
  "cefotil 500 mg tablet": { genericName: "Cefuroxime", dosageForm: "Tablet" },
  "clopid-as tablet": { genericName: "Clopidogrel + Aspirin", dosageForm: "Tablet" },
  "ecosprin 75 mg tablet": { genericName: "Aspirin", dosageForm: "Tablet" },
  "gelora oral gel": { genericName: "Miconazole 2% Oral Gel", dosageForm: "Oral Gel" },
  "klaricid 500 mg tablet": { genericName: "Clarithromycin", dosageForm: "Tablet" },
  "omidon 10 mg tablet": { genericName: "Domperidone", dosageForm: "Tablet" },
  "zimax 500 mg tablet": { genericName: "Azithromycin", dosageForm: "Tablet" },
  "anadol 50 mg capsule": { genericName: "Tramadol Hydrochloride", dosageForm: "Capsule" },
  "seroxat 20 mg tablet": { genericName: "Paroxetine", dosageForm: "Tablet" },
  "indever 40 mg tablet": { genericName: "Propranolol Hydrochloride", dosageForm: "Tablet" },
  "jasocaine a injection": { genericName: "Lidocaine Hydrochloride + Adrenaline", dosageForm: "Injection" },
  "atova 10 mg tablet": { genericName: "Atorvastatin", dosageForm: "Tablet" },
  "seclo 20 mg capsule": { genericName: "Omeprazole", dosageForm: "Capsule" },
  "ace 500 mg tablet": { genericName: "Paracetamol", dosageForm: "Tablet" },
};
const lookup: MedicineLookup = (name) => DB[name];
const bundle = shippedBundle();
const meds = (...names: string[]) => names.map((n) => resolveMedicine(n, bundle, lookup));
const run = (rx: string[], current: string[] = [], allergies: string[] = [], b = bundle) => check(b, meds(...rx), meds(...current), allergies, lookup);
const withConditions = (rx: string[], conditions: string[]) => check(bundle, meds(...rx), [], [], lookup, conditions).alerts;

describe("the lists that ship with the app", () => {
  it("every rule names groups that have medicines, with a valid severity", () => {
    const groupsWithMembers = new Set(Object.values(bundle.groups).flat());
    expect(bundle.rules.length).toBeGreaterThan(120);
    for (const [a, b, severity, effect, action] of bundle.rules) {
      expect(groupsWithMembers.has(a)).toBe(true);
      expect(groupsWithMembers.has(b)).toBe(true);
      expect(["serious", "caution"]).toContain(severity);
      expect(effect.length).toBeGreaterThan(15);
      expect(action.length).toBeGreaterThan(10);
    }
  });
  it("no pair of groups has two rules", () => {
    const keys = bundle.rules.map(([a, b]) => [a, b].sort().join("|"));
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe("naming medicines", () => {
  it("drops salts, strengths and brackets", () => {
    expect(drugKey("Diclofenac Sodium")).toBe("diclofenac");
    expect(drugKey("Warfarin Sodium")).toBe("warfarin");
    expect(drugKey("Sodium Valproate (valproic acid)")).toBe("sodium valproate");
    expect(drugKey("Frusemide (Furosemide)")).toBe("frusemide");
    expect(drugKey("Miconazole 2% Oral Gel")).toBe("miconazole");
    expect(drugKey("Epinephrine")).toBe("adrenaline");
  });
  it("knows which forms only act locally", () => {
    expect(isLocalForm("Cream")).toBe(true);
    expect(isLocalForm("Gel")).toBe(true);
    expect(isLocalForm("Eye Drops")).toBe(true);
    expect(isLocalForm("Mouthwash")).toBe(true);
    expect(isLocalForm("Oral Gel")).toBe(false);
    expect(isLocalForm("Tablet")).toBe(false);
    expect(isLocalForm("Suppository")).toBe(false);
    expect(isLocalForm("IV Injection")).toBe(false);
    // A soft gel capsule is swallowed; "drops" can be either, and the generic name says which
    expect(isLocalForm("Soft Gel Capsule")).toBe(false);
    expect(isLocalForm("Topical Gel")).toBe(true);
    expect(isLocalForm("Drops", "Ketotifen Eye prep")).toBe(true);
    expect(isLocalForm("Drops", "Amoxicillin")).toBe(false);
    expect(isLocalForm("Spray", "Lidocaine (lignocaine) Hydrochloride 2%, 10% Topical")).toBe(true);
    expect(isLocalForm("Spray", "Glyceryl Trinitrate (nitroglycerine)")).toBe(false);
    expect(isLocalForm("Oral Gel", "Miconazole 2% Oral Gel")).toBe(false);
  });
  it("recognises a brand that is not spelled exactly as the database has it", () => {
    const find = makeLookup([
      { fullName: "Napa 500mg Tablet", genericName: "Paracetamol", dosageForm: "Tablet" },
      { fullName: "Napa 120mg/5ml Syrup", genericName: "Paracetamol", dosageForm: "Syrup" },
      { fullName: "Napa Extra 500mg+65mg Tablet", genericName: "Paracetamol + Caffeine", dosageForm: "Tablet" },
      { fullName: "Napadol 50mg Capsule", genericName: "Tramadol Hydrochloride", dosageForm: "Capsule" },
      { fullName: "Profen 400mg Tablet", genericName: "Ibuprofen", dosageForm: "Tablet" },
      { fullName: "Profen Gel", genericName: "Ibuprofen", dosageForm: "Gel" },
      { fullName: "Xcream 1% Cream", genericName: "Clotrimazole 1% Topical", dosageForm: "Cream" },
      { fullName: "Duo 10mg Tablet", genericName: "Domperidone", dosageForm: "Tablet" },
      { fullName: "Duo 20mg Tablet", genericName: "Omeprazole", dosageForm: "Tablet" },
    ]);
    const keys = (name: string) => resolveMedicine(name, bundle, find).keys;
    expect(keys("Napa 500mg Tablet")).toEqual(["paracetamol"]);
    expect(keys("Napa 500")).toEqual(["paracetamol"]);
    expect(keys("napa 500MG")).toEqual(["paracetamol"]);
    expect(keys("Tab. Napa 500mg")).toEqual(["paracetamol"]);
    // "Napa" alone could be Napa or Napa Extra: only what they share is taken, and Napadol is another word
    expect(keys("Napa")).toEqual(["paracetamol"]);
    expect(keys("Napadol 50")).toEqual(["tramadol"]);
    // A name that stands for unrelated medicines is not guessed
    expect(keys("Duo")).toEqual([]);
    // Local only when every product it could be is local
    expect(resolveMedicine("Profen", bundle, find)).toMatchObject({ keys: ["ibuprofen"], local: false });
    expect(resolveMedicine("Xcream", bundle, find)).toMatchObject({ keys: ["clotrimazole"], local: true });
    expect(keys("Nap")).toEqual([]);
  });
  it("finds the medicine in a line typed by hand", () => {
    expect(resolveMedicine("Tab. Ibuprofen 400mg", bundle).keys).toEqual(["ibuprofen"]);
    expect(resolveMedicine("Cap Amoxicillin + Clavulanic acid 625", bundle).keys).toContain("amoxicillin");
    expect(resolveMedicine("Furosemide 40", bundle).keys).toEqual(["frusemide"]);
    expect(resolveMedicine("Xyzzy Forte", bundle).keys).toEqual([]);
  });
});

describe("checking a prescription", () => {
  it("is silent for a safe pair", () => {
    expect(run(["Moxacil 500 mg Capsule", "Napa 500 mg Tablet"]).alerts).toEqual([]);
  });
  it("flags an NSAID with warfarin as serious", () => {
    const { alerts } = run(["Profen 400 mg Tablet", "Warin 5 mg Tablet"]);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({ level: "serious", kind: "rule", a: "Profen 400 mg Tablet", b: "Warin 5 mg Tablet" });
    expect(alerts[0].effect).toMatch(/bleeding/i);
  });
  it("flags two NSAIDs, and paracetamol in two products", () => {
    expect(run(["Profen 400 mg Tablet", "Rolac 10 mg Tablet"]).alerts[0]).toMatchObject({ level: "serious", title: "Two of the same kind: NSAIDs" });
    const twice = run(["Napa 500 mg Tablet", "Napa Extra Tablet"]).alerts;
    expect(twice).toHaveLength(1);
    expect(twice[0]).toMatchObject({ level: "serious", kind: "rule" });
    expect(twice[0].effect).toMatch(/paracetamol/i);
  });
  it("flags the same ingredient twice when no rule covers it", () => {
    const { alerts } = run(["Moxacil 500 mg Capsule", "Moxaclav 625 mg Tablet"]);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({ level: "caution", kind: "duplicate" });
  });
  it("checks a new medicine against what the patient already takes, but not those against each other", () => {
    const { alerts } = run(["Flagyl 400 mg Tablet"], ["Warin 5 mg Tablet", "Ecosprin 75 mg Tablet"]);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({ level: "serious", a: "Flagyl 400 mg Tablet", b: "Warin 5 mg Tablet" });
    expect(run([], ["Warin 5 mg Tablet", "Ecosprin 75 mg Tablet"]).alerts).toEqual([]);
  });
  it("leaves creams and gels out, but not miconazole oral gel", () => {
    expect(run(["Voltalin Gel", "Warin 5 mg Tablet"]).alerts).toEqual([]);
    expect(run(["Gelora Oral Gel"], ["Warin 5 mg Tablet"]).alerts[0]).toMatchObject({ level: "serious" });
  });
  it("does not flag the two ingredients of one combination product against each other", () => {
    expect(run(["Clopid-AS Tablet"]).alerts).toEqual([]);
  });
  it("gives every reason when a pair interacts in more than one way, serious first", () => {
    const { alerts } = run(["Klaricid 500 mg Tablet", "Omidon 10 mg Tablet"]);
    expect(alerts.length).toBeGreaterThanOrEqual(2);
    expect(alerts.every((a) => a.level === "serious")).toBe(true);
    const mixed = run(["Zimax 500 mg Tablet", "Warin 5 mg Tablet", "Profen 400 mg Tablet"]).alerts;
    expect(mixed.map((a) => a.level)).toEqual(["serious", "caution"]);
  });
  it("covers the dental cases: tramadol with an SSRI, adrenaline with propranolol, clarithromycin with a statin", () => {
    expect(run(["Anadol 50 mg Capsule"], ["Seroxat 20 mg Tablet"]).alerts[0]).toMatchObject({ level: "serious" });
    expect(run(["Jasocaine A Injection"], ["Indever 40 mg Tablet"]).alerts[0]).toMatchObject({ level: "serious" });
    expect(run(["Klaricid 500 mg Tablet"], ["Atova 10 mg Tablet"]).alerts[0]).toMatchObject({ level: "serious" });
    expect(run(["Zimax 500 mg Tablet"], ["Atova 10 mg Tablet"]).alerts).toEqual([]);
  });
  it("says which lines it could not check", () => {
    const { alerts, unchecked } = run(["Xyzzy Forte", "Tab. Ibuprofen 400"], ["Warin 5 mg Tablet"]);
    expect(unchecked).toEqual(["Xyzzy Forte"]);
    expect(alerts[0]).toMatchObject({ level: "serious", a: "Tab. Ibuprofen 400" });
  });
});

describe("conditions: medical history, pregnancy and age", () => {
  it("every condition rule names a group that has medicines, and words to recognise the condition", () => {
    const groupsWithMembers = new Set(Object.values(bundle.groups).flat());
    expect(bundle.conditions!.length).toBeGreaterThan(60);
    const seen = new Set<string>();
    for (const [condition, words, group, severity, effect, action] of bundle.conditions!) {
      expect(groupsWithMembers.has(group)).toBe(true);
      expect(words.length).toBeGreaterThan(0);
      expect(["serious", "caution"]).toContain(severity);
      expect(effect.length).toBeGreaterThan(15);
      expect(action.length).toBeGreaterThan(8);
      expect(seen.has(`${condition}|${group}`)).toBe(false);
      seen.add(`${condition}|${group}`);
    }
  });
  it("warns from the medical history as the doctor wrote it", () => {
    expect(withConditions(["Profen 400 mg Tablet"], ["Bronchial asthma"])[0]).toMatchObject({ level: "caution", kind: "condition", a: "Profen 400 mg Tablet", b: "Bronchial asthma", title: "NSAIDs in asthma" });
    expect(withConditions(["Profen 400 mg Tablet"], ["CKD stage 3"])[0]).toMatchObject({ level: "serious", b: "CKD stage 3" });
    expect(withConditions(["Rolac 10 mg Tablet"], ["Peptic ulcer disease", "HTN"]).map((a) => a.level)).toEqual(["serious", "caution"]);
    expect(withConditions(["Anadol 50 mg Capsule"], ["Epilepsy"])[0]).toMatchObject({ level: "serious" });
    expect(withConditions(["Napa 500 mg Tablet"], ["Fatty liver"])[0]).toMatchObject({ level: "caution" });
    // Unrelated history, or a safe medicine, raises nothing
    expect(withConditions(["Moxacil 500 mg Capsule"], ["Bronchial asthma", "Diabetes"])).toEqual([]);
    expect(withConditions(["Profen 400 mg Tablet"], ["Thyroid nodule"])).toEqual([]);
  });
  it("leaves creams and gels out", () => {
    expect(withConditions(["Voltalin Gel"], ["Asthma", "Pregnant"])).toEqual([]);
  });
  it("warns in pregnancy and breastfeeding", () => {
    expect(withConditions(["Profen 400 mg Tablet"], ["Pregnant"])[0]).toMatchObject({ level: "serious", b: "Pregnant", title: "NSAIDs in pregnancy" });
    expect(withConditions(["Flagyl 400 mg Tablet"], ["Pregnant"])[0]).toMatchObject({ level: "caution" });
    expect(withConditions(["Moxacil 500 mg Capsule", "Napa 500 mg Tablet"], ["Pregnant"])).toEqual([]);
    expect(withConditions(["Anadol 50 mg Capsule"], ["Breastfeeding"])[0]).toMatchObject({ level: "serious" });
    expect(withConditions(["Profen 400 mg Tablet"], ["Breastfeeding"])).toEqual([]);
  });
  it("warns by age", () => {
    expect(ageConditions(8)).toEqual(["Child under 12", "Child under 16", "Under 18"]);
    expect(ageConditions(14)).toEqual(["Child under 16", "Under 18"]);
    expect(ageConditions(40)).toEqual([]);
    expect(ageConditions(70)).toEqual(["Age 65 or over"]);
    expect(ageConditions(null)).toEqual([]);
    expect(withConditions(["Ecosprin 75 mg Tablet"], ageConditions(14))[0]).toMatchObject({ level: "serious", title: "Aspirin in a child under 16" });
    expect(withConditions(["Anadol 50 mg Capsule"], ageConditions(8))[0]).toMatchObject({ level: "serious" });
    expect(withConditions(["Anadol 50 mg Capsule"], ageConditions(14))).toEqual([]);
    expect(withConditions(["Profen 400 mg Tablet"], ageConditions(70))[0]).toMatchObject({ level: "caution" });
    expect(withConditions(["Profen 400 mg Tablet"], ageConditions(30))).toEqual([]);
  });
});

describe("allergies", () => {
  it("stops the same medicine and the same class", () => {
    expect(run(["Moxacil 500 mg Capsule"], [], ["Amoxicillin"]).alerts[0]).toMatchObject({ level: "allergy", title: "Recorded allergy" });
    expect(run(["Moxaclav 625 mg Tablet"], [], ["Penicillin"]).alerts[0]).toMatchObject({ level: "allergy", title: "Same class as a recorded allergy" });
    expect(run(["Rolac 10 mg Tablet"], [], ["Profen 400 mg Tablet"]).alerts[0]).toMatchObject({ level: "allergy" });
  });
  it("treats aspirin and NSAID allergy as one", () => {
    expect(run(["Profen 400 mg Tablet"], [], ["Aspirin"]).alerts[0]).toMatchObject({ level: "allergy" });
    expect(run(["Ecosprin 75 mg Tablet"], [], ["NSAIDs"]).alerts[0]).toMatchObject({ level: "allergy" });
  });
  it("warns of a possible cross-reaction between penicillins and cephalosporins", () => {
    expect(run(["Cefotil 500 mg Tablet"], [], ["Penicillin"]).alerts[0]).toMatchObject({ level: "caution", kind: "allergy" });
  });
  it("applies to creams and gels too, and is silent for unrelated medicines", () => {
    expect(run(["Voltalin Gel"], [], ["Ibuprofen"]).alerts[0]).toMatchObject({ level: "allergy" });
    expect(run(["Napa 500 mg Tablet", "Zimax 500 mg Tablet"], [], ["Penicillin", "Sulfa"]).alerts).toEqual([]);
  });
  it("comes before everything else", () => {
    const { alerts } = run(["Moxacil 500 mg Capsule", "Profen 400 mg Tablet"], ["Warin 5 mg Tablet"], ["Penicillin"]);
    expect(alerts[0].level).toBe("allergy");
  });
});

describe("the softer layer: what the medicine database's own text names", () => {
  const withMentions = shippedBundle({ omeprazole: ["diazepam", "clopidogrel"], paracetamol: ["warfarin"] });
  it("gives a note when no reviewed rule covers the pair", () => {
    const b = { ...withMentions, mentions: { ...withMentions.mentions, azithromycin: ["omeprazole"] } };
    const { alerts } = check(b, meds("Zimax 500 mg Tablet", "Seclo 20 mg Capsule"), [], [], lookup);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({ level: "note", kind: "mention", quote: { of: "azithromycin", about: "omeprazole" } });
  });
  it("stays quiet when a reviewed rule already covers the pair", () => {
    const { alerts } = check(withMentions, meds("Napa 500 mg Tablet"), meds("Warin 5 mg Tablet"), [], lookup);
    expect(alerts).toHaveLength(1);
    expect(alerts[0].kind).toBe("rule");
  });
  it("reads names out of interaction text, other spellings included", () => {
    const known = new Set(["warfarin", "cyclosporine", "lithium", "methotrexate", "aspirin", "ibuprofen"]);
    expect(keysNamedIn("Increased risk of GI bleeding w/ warfarin and aspirin. May increase toxicity of lithium and methotrexate. Increased nephrotoxicity w/ ciclosporin.", known, "ibuprofen").sort()).toEqual(["aspirin", "cyclosporine", "lithium", "methotrexate", "warfarin"]);
    expect(sentencesNaming("May potentiate the effect of oral anticoagulants. Increased nephrotoxicity w/ ciclosporin and tacrolimus.", "cyclosporine")).toEqual(["Increased nephrotoxicity w/ ciclosporin and tacrolimus."]);
  });
});
