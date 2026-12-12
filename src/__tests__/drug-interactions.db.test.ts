/**
 * Drug interaction lists: importing the two files, what the browser downloads, the quoted
 * medicine-database notes, the Medicine Guide section, and saving a patient's medicines and
 * allergies. Run against a throwaway database only:
 * TEST_DATABASE_URL=postgresql://.../dental_test npm test
 */
import { describe, it, expect, beforeAll, afterAll, jest } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { NextRequest } from "next/server";

const dbUrl = process.env.TEST_DATABASE_URL;
const run = dbUrl && /scratch|test/.test(dbUrl) ? describe : describe.skip;

let signedIn: Record<string, unknown> | null = null;
jest.mock("../lib/auth", () => ({ auth: async () => (signedIn ? { user: signedIn } : null) }));

run("drug interactions (database)", () => {
  let db: typeof import("../lib/db");
  let server: typeof import("../lib/drug-interactions-server");
  let pure: typeof import("../lib/drug-interactions");
  let admin: typeof import("../app/api/superadmin/drug-interactions/route");
  let lists: typeof import("../app/api/drug-interactions/route");
  let quote: typeof import("../app/api/drug-interactions/quote/route");
  const superAdmin = { id: 0, userType: "superadmin", licenseId: null };
  const doctor = { id: 5, userType: "doctor", licenseId: 1, activeChamberId: 1 };
  const json = async (res: Response) => ({ status: res.status, body: await res.json() });
  const shipped = (file: string) => readFileSync(join(process.cwd(), "docs/drug-interactions", file), "utf8");
  const post = (body: unknown) => admin.POST(new NextRequest("http://localhost/api", { method: "POST", body: JSON.stringify(body) }));

  beforeAll(async () => {
    process.env.DATABASE_URL = dbUrl;
    db = await import("../lib/db");
    server = await import("../lib/drug-interactions-server");
    pure = await import("../lib/drug-interactions");
    admin = await import("../app/api/superadmin/drug-interactions/route");
    lists = await import("../app/api/drug-interactions/route");
    quote = await import("../app/api/drug-interactions/quote/route");
    await db.rawPrisma.interactionRule.deleteMany();
    await db.rawPrisma.conditionRule.deleteMany();
    await db.rawPrisma.drugGroupMember.deleteMany();
    await db.rawPrisma.interactionImport.deleteMany();
    await db.rawPrisma.drugBrand.deleteMany();
    await db.rawPrisma.drugImport.deleteMany();
    const imp = await db.rawPrisma.drugImport.create({ data: { status: "done", rowCount: 5, finishedAt: new Date() } });
    const row = (brandName: string, genericName: string, dosageForm: string, interactions: string) => ({ importId: imp.id, brandName, fullName: `${brandName} ${dosageForm}`, genericName, strength: "", dosageForm, manufacturer: "Acme", interactions });
    await db.rawPrisma.drugBrand.createMany({
      data: [
        row("Profen", "Ibuprofen", "Tablet", "Increased risk of GI bleeding w/ warfarin and aspirin. May increase toxicity of lithium and methotrexate. Increased nephrotoxicity w/ ciclosporin."),
        row("Warin", "Warfarin Sodium", "Tablet", "Effect increased by metronidazole."),
        row("Seclo", "Omeprazole", "Capsule", "May prolong the elimination of diazepam. Reduces the effect of clopidogrel."),
        row("Sedil", "Diazepam", "Tablet", ""),
        row("Combo", "Omeprazole + Diazepam", "Capsule", "Names warfarin, but a combination's text is not pinned on one ingredient."),
        row("Clopid", "Clopidogrel", "Tablet", ""),
        row("Litho", "Lithium Carbonate", "Tablet", ""),
        row("Flagyl", "Metronidazole", "Tablet", ""),
        row("Epival", "Sodium Valproate (valproic acid)", "Tablet", "Carbapenems lower valproate levels. Aspirin displaces it; lamotrigine levels rise."),
        row("Voltalin", "Diclofenac Sodium", "Tablet", "Avoid w/ warfarin."),
        row("Lamictal", "Lamotrigine", "Tablet", "Levels raised by valproate."),
      ],
    });
  });
  afterAll(async () => {
    await db.rawPrisma.$disconnect();
  });

  it("only the super admin may import or read the lists' admin page; every signed-in user may download them", async () => {
    signedIn = null;
    expect((await admin.GET()).status).toBe(401);
    expect((await lists.GET(new NextRequest("http://localhost/api"))).status).toBe(401);
    signedIn = doctor;
    expect((await admin.GET()).status).toBe(403);
    expect((await post({ classes: "x", rules: "y" })).status).toBe(403);
    expect((await lists.GET(new NextRequest("http://localhost/api"))).status).toBe(200);
  });

  it("a mistake in either file imports nothing and says which row", async () => {
    signedIn = superAdmin;
    const classes = "group,group_name,ingredient\nNSAID,NSAIDs,Ibuprofen\nWARFARIN,Warfarin,Warfarin Sodium\n";
    const bad = await json(await post({ classes, rules: 'group_a,group_b,severity,effect,action\nNSAID,WARFARIN,deadly,"Bleeding risk is much higher",Avoid the pair\nNSAID,STATIN,caution,"Something happens here",Watch\n' }));
    expect(bad.status).toBe(400);
    expect(bad.body.errors.join(" ")).toMatch(/row 2: severity must be serious or caution/);
    expect(bad.body.errors.join(" ")).toMatch(/row 3: the group STATIN is not in the classes file/);
    expect(await db.rawPrisma.interactionRule.count()).toBe(0);
    expect((await json(await post({ classes }))).status).toBe(400);
  });

  it("imports the lists that ship with the app, replacing what was there", async () => {
    signedIn = superAdmin;
    const first = await json(await post({ classes: "group,group_name,ingredient\nOLD,Old,Paracetamol\n", rules: "group_a,group_b,severity,effect,action\nOLD,OLD,caution,An old rule that must go away,Nothing to do here\n" }));
    expect(first.status).toBe(200);
    const res = await json(await post({ classes: shipped("drug-classes.csv"), rules: shipped("interaction-rules.csv") }));
    expect(res.status).toBe(200);
    expect(res.body.rules).toBeGreaterThan(120);
    expect(await db.rawPrisma.interactionRule.count({ where: { groupA: "OLD" } })).toBe(0);
    const status = await json(await admin.GET());
    expect(status.body.rules).toBe(res.body.rules);
    expect(status.body.serious + status.body.caution).toBe(res.body.rules);
    expect(status.body.names.NSAID).toBe("NSAIDs");
    expect(status.body.ingredients.WARFARIN).toEqual(["Warfarin Sodium"]);
  });

  it("warns about a name the medicine database does not have", async () => {
    signedIn = superAdmin;
    const res = await json(await post({ classes: "group,group_name,ingredient\nNSAID,NSAIDs,Ibuprofen\nNSAID,NSAIDs,Ibuprofin\nWARFARIN,Warfarin,Warfarin Sodium\n", rules: "group_a,group_b,severity,effect,action\nNSAID,WARFARIN,serious,Bleeding risk is much higher,Avoid the pair\n" }));
    expect(res.status).toBe(200);
    expect(res.body.warnings.join(" ")).toMatch(/Not in the medicine database, so it will never match a prescription picked from it: Ibuprofin\./);
    await post({ classes: shipped("drug-classes.csv"), rules: shipped("interaction-rules.csv") });
  });

  it("the conditions file is optional: imported with the others, and kept when left out", async () => {
    signedIn = superAdmin;
    const classes = shipped("drug-classes.csv");
    const rules = shipped("interaction-rules.csv");
    const bad = await json(await post({ classes, rules, conditions: "condition,keywords,group,severity,effect,action\nAsthma,asthma,NOSUCH,caution,Wheezing can be triggered here,Ask first\nAsthma,,NSAID,caution,Wheezing can be triggered here,Ask first\n" }));
    expect(bad.status).toBe(400);
    expect(bad.body.errors.join(" ")).toMatch(/Conditions file, row 2: the group NOSUCH is not in the classes file/);
    expect(bad.body.errors.join(" ")).toMatch(/Conditions file, row 3: keywords are needed/);
    expect(await db.rawPrisma.conditionRule.count()).toBe(0);

    const all = await json(await post({ classes, rules, conditions: shipped("condition-rules.csv") }));
    expect(all.status).toBe(200);
    expect(all.body.conditions).toBeGreaterThan(60);
    // Without the third file the condition rules stay as they are
    const two = await json(await post({ classes, rules }));
    expect(two.body.conditions).toBe(all.body.conditions);
    expect(await db.rawPrisma.conditionRule.count()).toBe(all.body.conditions);
    const status = await json(await admin.GET());
    expect(status.body.conditionList).toHaveLength(all.body.conditions);

    // The conditions file by itself: the other lists are untouched, and browsers are told to fetch again
    signedIn = doctor;
    const etag = (await lists.GET(new NextRequest("http://localhost/api"))).headers.get("etag");
    signedIn = superAdmin;
    const rulesBefore = await db.rawPrisma.interactionRule.count();
    const alone = await json(await post({ conditions: "condition,keywords,group,severity,effect,action\nAsthma,asthma|wheez,NSAID,caution,Wheezing can be triggered here,Ask first\n" }));
    expect(alone).toMatchObject({ status: 200, body: { conditions: 1, rules: rulesBefore } });
    expect(await db.rawPrisma.interactionRule.count()).toBe(rulesBefore);
    signedIn = doctor;
    expect((await lists.GET(new NextRequest("http://localhost/api"))).headers.get("etag")).not.toBe(etag);
    signedIn = superAdmin;
    const wrong = await json(await post({ conditions: "condition,keywords,group,severity,effect,action\nAsthma,asthma,NOSUCH,caution,Wheezing can be triggered here,Ask first\n" }));
    expect(wrong.status).toBe(400);
    expect(await db.rawPrisma.conditionRule.count()).toBe(1);
    // One file of the pair without the other is refused
    expect((await json(await post({ classes }))).status).toBe(400);
    await post({ conditions: shipped("condition-rules.csv") });
    expect(await db.rawPrisma.conditionRule.count()).toBe(all.body.conditions);

    signedIn = doctor;
    const bundle = (await (await lists.GET(new NextRequest("http://localhost/api"))).json()) as import("../lib/drug-interactions").InteractionBundle;
    const asthma = bundle.conditions!.find(([condition, , group]) => condition === "Asthma" && group === "NSAID")!;
    expect(asthma[1]).toContain("asthma");
    const meds = [pure.resolveMedicine("Ibuprofen 400", bundle)];
    expect(pure.check(bundle, meds, [], [], undefined, ["Bronchial asthma"]).alerts[0]).toMatchObject({ kind: "condition", level: "caution", b: "Bronchial asthma" });
    expect(pure.check(bundle, meds, [], [], undefined, ["Pregnant"]).alerts[0]).toMatchObject({ kind: "condition", level: "serious" });
  });

  it("gives a medicine's own pregnancy text and child dose", async () => {
    const imp = await db.rawPrisma.drugImport.findFirstOrThrow({ orderBy: { id: "desc" } });
    await db.rawPrisma.drugBrand.createMany({
      data: [
        { importId: imp.id, brandName: "Napa", fullName: "Napa Syrup", genericName: "Paracetamol", strength: "120mg/5ml", dosageForm: "Syrup", manufacturer: "Acme", pregnancyLactation: "Pregnancy category B. Safe in lactation.", childDose: "10-15 mg/kg every 4-6 hours." },
        { importId: imp.id, brandName: "Napa Extra", fullName: "Napa Extra Tablet", genericName: "Paracetamol + Caffeine", strength: "500mg + 65mg", dosageForm: "Tablet", manufacturer: "Acme", pregnancyLactation: "Combination text.", childDose: "Not for children." },
      ],
    });
    signedIn = doctor;
    expect((await json(await quote.GET(new NextRequest("http://localhost/api?of=paracetamol&note=child")))).body).toEqual({ generic: "Paracetamol", text: "10-15 mg/kg every 4-6 hours." });
    expect((await json(await quote.GET(new NextRequest("http://localhost/api?of=paracetamol&note=pregnancy")))).body).toEqual({ generic: "Paracetamol", text: "Pregnancy category B. Safe in lactation." });
    // Only a combination has text: better than nothing
    expect((await json(await quote.GET(new NextRequest("http://localhost/api?of=caffeine&note=child")))).body).toEqual({ generic: "Paracetamol + Caffeine", text: "Not for children." });
    expect((await json(await quote.GET(new NextRequest("http://localhost/api?of=ibuprofen&note=pregnancy")))).body).toEqual({ generic: "", text: "" });
  });

  it("a rule the reviewer marked remove is left out", async () => {
    signedIn = superAdmin;
    const before = await db.rawPrisma.interactionRule.count();
    const rules = shipped("interaction-rules.csv").split("\n");
    const head = rules[0].split(",");
    expect(head[head.length - 1].trim()).toBe("decision");
    // Mark the first rule (NSAID with NSAID) as removed by its reviewer
    rules[1] = rules[1].replace(/,\s*$/, ",remove");
    const res = await json(await post({ classes: shipped("drug-classes.csv"), rules: rules.join("\n") }));
    expect(res.status).toBe(200);
    expect(res.body.rules).toBe(before - 1);
    expect(res.body.warnings.join(" ")).toMatch(/left out/);
    await post({ classes: shipped("drug-classes.csv"), rules: shipped("interaction-rules.csv") });
    expect(await db.rawPrisma.interactionRule.count()).toBe(before);
  });

  it("the browser gets everything it needs once, then only 'not modified'", async () => {
    signedIn = doctor;
    const res = await lists.GET(new NextRequest("http://localhost/api"));
    const etag = res.headers.get("etag")!;
    const bundle = (await res.json()) as import("../lib/drug-interactions").InteractionBundle;
    expect(bundle.groups.ibuprofen).toContain("NSAID");
    expect(bundle.groups.warfarin).toEqual(expect.arrayContaining(["WARFARIN", "ANTICOAGULANT"]));
    // The softer layer: names read out of each single medicine's own text
    expect(bundle.mentions.ibuprofen.sort()).toEqual(["lithium", "warfarin"]); // aspirin, methotrexate and ciclosporin are not in this small test list
    expect(bundle.mentions.omeprazole.sort()).toEqual(["clopidogrel", "diazepam"]);
    expect(bundle.mentions.warfarin).toEqual(["metronidazole"]);
    expect(bundle.mentions.diazepam).toBeUndefined();
    const again = await lists.GET(new NextRequest("http://localhost/api", { headers: { "if-none-match": etag } }));
    expect(again.status).toBe(304);

    // And it is enough to check a prescription with no further request
    const lookup = (name: string) => ({ "profen tablet": { genericName: "Ibuprofen", dosageForm: "Tablet" }, "warin tablet": { genericName: "Warfarin Sodium", dosageForm: "Tablet" }, "seclo capsule": { genericName: "Omeprazole", dosageForm: "Capsule" }, "sedil tablet": { genericName: "Diazepam", dosageForm: "Tablet" } })[name];
    const meds = (...n: string[]) => n.map((x) => pure.resolveMedicine(x, bundle, lookup));
    expect(pure.check(bundle, meds("Profen Tablet"), meds("Warin Tablet"), [], lookup).alerts[0]).toMatchObject({ level: "serious", kind: "rule" });
    expect(pure.check(bundle, meds("Seclo Capsule", "Sedil Tablet"), [], [], lookup).alerts[0]).toMatchObject({ level: "note", quote: { of: "omeprazole", about: "diazepam" } });
  });

  it("a new import changes what browsers are told", async () => {
    signedIn = doctor;
    const before = (await lists.GET(new NextRequest("http://localhost/api"))).headers.get("etag");
    signedIn = superAdmin;
    await post({ classes: shipped("drug-classes.csv"), rules: shipped("interaction-rules.csv") });
    signedIn = doctor;
    expect((await lists.GET(new NextRequest("http://localhost/api"))).headers.get("etag")).not.toBe(before);
  });

  it("quotes the sentence behind a note", async () => {
    signedIn = doctor;
    const res = await json(await quote.GET(new NextRequest("http://localhost/api?of=omeprazole&about=diazepam")));
    expect(res.body).toEqual({ generic: "Omeprazole", sentences: ["May prolong the elimination of diazepam."] });
    const other = await json(await quote.GET(new NextRequest("http://localhost/api?of=ibuprofen&about=cyclosporine")));
    expect(other.body.sentences).toEqual(["Increased nephrotoxicity w/ ciclosporin."]);
    expect((await json(await quote.GET(new NextRequest("http://localhost/api?of=diazepam&about=warfarin")))).body.sentences).toEqual([]);
    // A name whose first word many medicines share ("sodium") is still found, and so is another spelling of it
    const valproate = await json(await quote.GET(new NextRequest("http://localhost/api?of=sodium%20valproate&about=lamotrigine")));
    expect(valproate.body).toEqual({ generic: "Sodium Valproate (valproic acid)", sentences: ["lamotrigine levels rise."] });
    expect((await json(await quote.GET(new NextRequest("http://localhost/api?of=lamotrigine&about=sodium%20valproate")))).body.sentences).toEqual(["Levels raised by valproate."]);
    signedIn = null;
    expect((await quote.GET(new NextRequest("http://localhost/api?of=a&about=b"))).status).toBe(401);
  });

  it("a patient's medicines and allergies are saved by anyone who may see the patient, and by no one else", async () => {
    const route = await import("../app/api/patients/[id]/medicines/route");
    const stamp = Date.now();
    const clinic = async (n: string) => {
      const license = await db.rawPrisma.license.create({ data: { clinicName: `Drugs ${n} ${stamp}` } });
      const admin = await db.rawPrisma.user.create({ data: { licenseId: license.id, username: `dr${n}${stamp}`, password: "x", firstName: "D", lastName: n, userType: "admin" } });
      const patient = await db.rawPrisma.patient.create({ data: { licenseId: license.id, patientNo: 1, name: `Patient ${n}`, createdBy: admin.id } });
      return { license, admin, patient };
    };
    const A = await clinic("A");
    const B = await clinic("B");
    const patch = (as: typeof A, patientId: number, body: unknown) =>
      db.withLicense(as.license.id, async () => {
        signedIn = { id: as.admin.id, userType: "admin", licenseId: as.license.id };
        const res = await route.PATCH(new NextRequest(`http://localhost/api/patients/${patientId}/medicines`, { method: "PATCH", body: JSON.stringify(body) }), { params: Promise.resolve({ id: String(patientId) }) });
        return { status: res.status, body: await res.json().catch(() => null) };
      });

    const saved = await patch(A, A.patient.id, { currentMedicines: ["Warfarin", " warfarin ", "Ecosprin 75"], drugAllergies: ["Penicillin"] });
    expect(saved).toEqual({ status: 200, body: { currentMedicines: ["warfarin", "Ecosprin 75"], drugAllergies: ["Penicillin"], pregnancyStatus: null, pregnancyNotedAt: null } });
    // One list at a time leaves the other alone
    expect((await patch(A, A.patient.id, { drugAllergies: [] })).body).toMatchObject({ currentMedicines: ["warfarin", "Ecosprin 75"], drugAllergies: [] });
    // Pregnancy is dated when recorded, and the date goes when it is cleared
    const pregnant = await patch(A, A.patient.id, { pregnancyStatus: "pregnant" });
    expect(pregnant.body.pregnancyStatus).toBe("pregnant");
    expect(Date.now() - Date.parse(pregnant.body.pregnancyNotedAt)).toBeLessThan(60_000);
    expect(pregnant.body.currentMedicines).toEqual(["warfarin", "Ecosprin 75"]);
    expect((await patch(A, A.patient.id, { pregnancyStatus: null })).body).toMatchObject({ pregnancyStatus: null, pregnancyNotedAt: null });
    expect((await patch(A, A.patient.id, { pregnancyStatus: "maybe" })).status).toBe(400);
    expect((await patch(A, A.patient.id, { currentMedicines: ["x".repeat(121)] })).status).toBe(400);
    // Another clinic can neither see nor change this patient
    expect((await patch(B, A.patient.id, { drugAllergies: ["Aspirin"] })).status).toBeGreaterThanOrEqual(403);
    expect((await db.rawPrisma.patient.findUniqueOrThrow({ where: { id: A.patient.id } })).drugAllergies).toEqual([]);
    signedIn = null;
    expect((await route.PATCH(new NextRequest("http://localhost/api", { method: "PATCH", body: "{}" }), { params: Promise.resolve({ id: String(A.patient.id) }) })).status).toBe(401);
  });

  it("the Medicine Guide lists a medicine's reviewed interactions, serious first", async () => {
    const forIbuprofen = await server.interactionsFor("Ibuprofen");
    expect(forIbuprofen.length).toBeGreaterThan(8);
    expect(forIbuprofen[0].severity).toBe("serious");
    const withAnticoagulants = forIbuprofen.find((i) => i.with === "Anticoagulants")!;
    expect(withAnticoagulants).toMatchObject({ severity: "serious", own: "NSAIDs" });
    expect(withAnticoagulants.examples.length).toBeGreaterThan(0);
    expect(forIbuprofen.some((i) => i.with.startsWith("Another of the same kind"))).toBe(true);
    expect(await server.interactionsFor("Chlorhexidine Gluconate")).toEqual([]);
  });
});
