import { ANAESTHETICS, anaestheticDose, dosesPerDay, durationDays, matchingTemplates, normalizeAnaesthetic, paracetamolOverLimit, paracetamolPerUnit, runningCourses, weightKg } from "@/lib/rx-safety";
import type { Medicine } from "@/lib/types";

const med = (name: string, duration: string, extra: Partial<Medicine> = {}): Medicine => ({ name, dosage_type: "", dose: "1+0+1", duration, meal: "", others_instruction: "", ...extra });

describe("how long a course runs", () => {
  it("reads days, weeks and months in English and Bangla", () => {
    expect(durationDays("5 days")).toBe(5);
    expect(durationDays("7 Days")).toBe(7);
    expect(durationDays("৫ দিন")).toBe(5);
    expect(durationDays("2 weeks")).toBe(14);
    expect(durationDays("১ সপ্তাহ")).toBe(7);
    expect(durationDays("1 month")).toBe(30);
    expect(durationDays("২ মাস")).toBe(60);
    expect(durationDays("10")).toBe(10);
    expect(durationDays("Continue")).toBe(90);
    expect(durationDays("চলবে")).toBe(90);
    expect(durationDays("")).toBeNull();
    expect(durationDays("as needed")).toBeNull();
  });

  it("lists the medicines still running today", () => {
    const previous = [
      { date: "2026-12-06", medicines: [med("Advel 200mg Tablet", "7 days"), med("Amezol 400mg Tablet", "3 days"), med("Mystery", "sos")] },
      { date: "2026-11-01", medicines: [med("Old 5mg Tablet", "5 days"), med("Farevan 5mg Tablet", "Continue")] },
    ];
    expect(runningCourses(previous, "2026-12-10")).toEqual([
      { name: "Advel 200mg Tablet", date: "2026-12-06", daysLeft: 3, assumed: false },
      // No readable length: taken as 7 days, and said so
      { name: "Mystery", date: "2026-12-06", daysLeft: 3, assumed: true },
      { name: "Farevan 5mg Tablet", date: "2026-11-01", daysLeft: 51, assumed: false },
    ]);
    // The last day of a course has passed
    expect(runningCourses(previous, "2026-12-13").map((c) => c.name)).toEqual(["Farevan 5mg Tablet"]);
    // A visit dated after today is not "earlier"
    expect(runningCourses([{ date: "2026-12-20", medicines: [med("X", "5 days")] }], "2026-12-10")).toEqual([]);
  });

  it("adds up a tapered course, and keeps the latest of a repeated medicine", () => {
    const tapered = med("Pred 5mg Tablet", "", { taper: [{ dose: "2+0+0", duration: "3 days" }, { dose: "1+0+0", duration: "3 days" }] });
    expect(runningCourses([{ date: "2026-12-05", medicines: [tapered] }], "2026-12-10")[0]).toMatchObject({ daysLeft: 1 });
    const twice = [
      { date: "2026-12-01", medicines: [med("Seclo 20mg Capsule", "1 month")] },
      { date: "2026-12-08", medicines: [med("Seclo 20mg Capsule", "14 days")] },
    ];
    expect(runningCourses(twice, "2026-12-10")).toEqual([{ name: "Seclo 20mg Capsule", date: "2026-12-08", daysLeft: 12, assumed: false }]);
  });
});

describe("paracetamol in a day", () => {
  it("reads a dose pattern", () => {
    expect(dosesPerDay("1+0+1")).toBe(2);
    expect(dosesPerDay("1+1+1+1")).toBe(4);
    expect(dosesPerDay("১+০+১")).toBe(2);
    expect(dosesPerDay("½+0+½")).toBe(1);
    expect(dosesPerDay("1/2 + 1/2 + 1/2")).toBe(1.5);
    expect(dosesPerDay("2")).toBeNull();
    expect(dosesPerDay("when needed")).toBeNull();
  });
  it("reads the strength of one tablet, suppository or spoonful", () => {
    expect(paracetamolPerUnit("Paracetamol", "500mg", "Tablet")).toBe(500);
    expect(paracetamolPerUnit("Paracetamol", "1 gm", "Tablet")).toBe(1000);
    expect(paracetamolPerUnit("Paracetamol + Caffeine", "500mg + 65mg", "Tablet")).toBe(500);
    expect(paracetamolPerUnit("Tramadol Hydrochloride + Paracetamol", "37.5mg + 325mg", "Tablet")).toBe(325);
    expect(paracetamolPerUnit("Paracetamol", "120mg/5ml", "Syrup")).toBe(120);
    expect(paracetamolPerUnit("Paracetamol", "250mg", "Suppository")).toBe(250);
    // Drops and injections are measured in ways a dose pattern does not show
    expect(paracetamolPerUnit("Paracetamol", "80mg/ml", "Paediatric Drops")).toBeNull();
    expect(paracetamolPerUnit("Paracetamol", "1gm/100ml", "IV Infusion")).toBeNull();
    expect(paracetamolPerUnit("Ibuprofen", "400mg", "Tablet")).toBeNull();
  });
  const napa = (dose: string) => ({ name: "Napa 500mg Tablet", generic: "Paracetamol", strength: "500mg", form: "Tablet", dose });
  const extra = (dose: string) => ({ name: "Napa Extra Tablet", generic: "Paracetamol + Caffeine", strength: "500mg + 65mg", form: "Tablet", dose });
  const syrup = (dose: string) => ({ name: "Napa Syrup", generic: "Paracetamol", strength: "120mg/5ml", form: "Syrup", dose });
  it("accepts 4 g a day in an adult and flags more, across products", () => {
    const adult = { ageYears: 40, weightKg: null };
    expect(paracetamolOverLimit([napa("2+2+2+2")], adult)).toBeNull();
    expect(paracetamolOverLimit([napa("2+2+2+2"), extra("1+0+1")], adult)).toMatchObject({ mgPerDay: 5000, limit: 4000, names: ["Napa 500mg Tablet", "Napa Extra Tablet"] });
    // A small adult has a lower limit
    expect(paracetamolOverLimit([napa("2+2+2+2")], { ageYears: 40, weightKg: 42 })).toMatchObject({ mgPerDay: 4000, limit: 2520, perKg: 95 });
    expect(paracetamolOverLimit([napa("1+1+1")], { ageYears: 40, weightKg: 42 })).toBeNull();
  });
  it("checks a child by weight, and only when the weight is known", () => {
    expect(paracetamolOverLimit([syrup("2+2+2+2")], { ageYears: 4, weightKg: 16 })).toBeNull(); // 960 mg against 1200
    expect(paracetamolOverLimit([syrup("3+3+3+3")], { ageYears: 4, weightKg: 16 })).toMatchObject({ mgPerDay: 1440, limit: 1200, perKg: 90, estimated: true });
    expect(paracetamolOverLimit([napa("1+1+1+1")], { ageYears: 6, weightKg: 20 })).toMatchObject({ mgPerDay: 2000, limit: 1500 });
    expect(paracetamolOverLimit([napa("1+1+1+1")], { ageYears: 6, weightKg: null })).toBeNull();
  });
  it("says nothing when the dose cannot be read", () => {
    expect(paracetamolOverLimit([napa("as needed")], { ageYears: 40, weightKg: null })).toBeNull();
    expect(paracetamolOverLimit([], { ageYears: 40, weightKg: null })).toBeNull();
  });
  it("reads a weight however it is typed", () => {
    expect(weightKg("62")).toBe(62);
    expect(weightKg("62.5 kg")).toBe(62.5);
    expect(weightKg("৬২ কেজি")).toBe(62);
    expect(weightKg("")).toBeNull();
    expect(weightKg("0")).toBeNull();
  });
});

describe("local anaesthetic", () => {
  const lido = "Lidocaine 2% with adrenaline 1:80,000";
  it("works out what was given and the most that may be given", () => {
    // 2 cartridges of 1.8 ml at 20 mg/ml = 72 mg; adrenaline 12.5 mcg/ml
    expect(anaestheticDose({ agent: lido, cartridges: "2", volume: "1.8", note: "" }, 60)).toEqual({ givenMg: 72, givenPerKg: 1.2, adrenalineMcg: 45, maxCartridges: 11.6, maxMg: 420, byWeight: true, over: false });
    // No weight: the adult maximum
    expect(anaestheticDose({ agent: lido, cartridges: "", volume: "2.2", note: "" }, null)).toMatchObject({ givenMg: null, maxMg: 500, maxCartridges: 11.3, byWeight: false, over: false });
    // A 20 kg child: 140 mg is under 4 cartridges of 1.8 ml
    const child = anaestheticDose({ agent: lido, cartridges: "4", volume: "1.8", note: "" }, 20)!;
    expect(child).toMatchObject({ givenMg: 144, maxMg: 140, maxCartridges: 3.8, byWeight: true, over: true });
    expect(anaestheticDose({ agent: "Articaine 4% with adrenaline 1:100,000", cartridges: "1", volume: "1.7", note: "" }, 70)).toMatchObject({ givenMg: 68, adrenalineMcg: 17, maxMg: 490 });
    expect(anaestheticDose({ agent: "Something else", cartridges: "2", volume: "1.8", note: "" }, 60)).toBeNull();
  });
  it("every listed anaesthetic has sane numbers", () => {
    for (const a of ANAESTHETICS) {
      expect(a.mgPerMl).toBeGreaterThan(0);
      expect(a.maxPerKg * 70).toBeGreaterThanOrEqual(a.maxMg * 0.9);
      expect(a.keys.includes("adrenaline")).toBe(a.adrenalineMcgPerMl > 0);
    }
  });
  it("cleans what is saved", () => {
    expect(normalizeAnaesthetic({ agent: " Lidocaine 2% plain ", cartridges: "1.5", volume: "9", note: 4 })).toEqual({ agent: "Lidocaine 2% plain", cartridges: "1.5", volume: "1.8", note: "" });
    expect(normalizeAnaesthetic(null)).toEqual({ agent: "", cartridges: "", volume: "1.8", note: "" });
  });
});

describe("sets offered for this visit", () => {
  const templates = [{ name: "Post-Extraction Kit" }, { name: "RCT medicines" }, { name: "Pulpitis" }, { name: "My standard set" }, { name: "Scaling advice" }, { name: "Implant aftercare" }];
  const offered = (names: string[]) => matchingTemplates(templates, names).map((m) => `${m.template.name} <- ${m.because}`);
  it("matches a set to a treatment or diagnosis by its telling words", () => {
    expect(offered(["Surgical extraction"])).toEqual(["Post-Extraction Kit <- Surgical extraction"]);
    expect(offered(["Irreversible pulpitis", "RCT"])).toEqual(["RCT medicines <- RCT", "Pulpitis <- Irreversible pulpitis"]);
    expect(offered(["Scaling and polishing"])).toEqual(["Scaling advice <- Scaling and polishing"]);
    expect(offered(["Dental implant placement"])).toEqual(["Implant aftercare <- Dental implant placement"]);
    // Sharing one long word is enough; a short or everyday word is not
    expect(matchingTemplates([{ name: "Pulpitis pain set" }], ["Irreversible pulpitis"]).map((m) => m.because)).toEqual(["Irreversible pulpitis"]);
    expect(matchingTemplates([{ name: "Root canal advice" }], ["Root stump"])).toEqual([]);
    expect(matchingTemplates([{ name: "Acute pain set" }], ["Acute pulpitis", "Painful tooth"])).toEqual([]);
  });
  it("offers nothing for an unrelated visit, or for a set with no telling word in its name", () => {
    expect(offered(["Composite filling"])).toEqual([]);
    expect(offered([])).toEqual([]);
    expect(matchingTemplates([{ name: "My standard set" }], ["Standard treatment"])).toEqual([]);
  });
});
