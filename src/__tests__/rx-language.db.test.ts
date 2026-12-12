/**
 * Prescription language: dose, meal, duration and advice lists kept per language, and each
 * doctor's choice of language.
 * Run against a throwaway database only: TEST_DATABASE_URL=postgresql://.../dental_test npm test
 */
import { describe, it, expect, beforeAll, afterAll, jest } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { toBanglaDigits, languageOf, durationOrder, defaultMeal } from "../lib/rx-language";

const dbUrl = process.env.TEST_DATABASE_URL;
const run = dbUrl && /scratch|test/.test(dbUrl) ? describe : describe.skip;

let signedIn: Record<string, unknown> | null = null;
jest.mock("../lib/auth", () => ({ auth: async () => (signedIn ? { user: signedIn } : null) }));

describe("prescription language helpers", () => {
  it("writes Bangla doses with Bangla digits and tells the languages apart", () => {
    expect(toBanglaDigits("1+0+1")).toBe("১+০+১");
    expect(toBanglaDigits("½+0+½ for 10 days")).toBe("½+০+½ for ১০ days");
    expect(languageOf("খাবার পরে")).toBe("bn");
    expect(languageOf("৭ দিন")).toBe("bn");
    expect(languageOf("1+0+1")).toBe("en");
    expect(defaultMeal("en")).toBe("After Meal");
    expect(defaultMeal("bn")).toBe("খাবার পরে");
  });

  it("puts durations in time order in both languages", () => {
    const en = ["Continue", "1 month", "10 days", "Once", "3 days", "2 weeks", "As told"];
    expect([...en].sort((a, b) => durationOrder(a) - durationOrder(b))).toEqual(["Once", "3 days", "10 days", "2 weeks", "1 month", "As told", "Continue"]);
    const bn = ["চলবে", "১ মাস", "১০ দিন", "একবার", "৩ দিন"];
    expect([...bn].sort((a, b) => durationOrder(a) - durationOrder(b))).toEqual(["একবার", "৩ দিন", "১০ দিন", "১ মাস", "চলবে"]);
  });
});

run("prescription language (database)", () => {
  let db: typeof import("../lib/db");
  let lists: typeof import("../app/api/settings/[entity]/route");
  let importer: typeof import("../app/api/settings/[entity]/import/route");
  let layout: typeof import("../app/api/print-layout/route");
  let mine: typeof import("../app/api/account/rx-language/route");
  const stamp = Date.now();
  let licA = 0;
  let licB = 0;
  const users: Record<string, Record<string, unknown>> = {};

  const call = async <T,>(who: string, fn: () => Promise<Response>, license: number | null = licA) => {
    signedIn = users[who];
    const res = license ? await db.withLicense(license, fn) : await fn();
    return { status: res.status, body: (await res.json()) as T & Record<string, any> };
  };
  const req = (url: string, method: string, body?: unknown) =>
    new NextRequest(`http://localhost${url}`, { method, body: body ? JSON.stringify(body) : undefined, headers: { "Content-Type": "application/json" } });
  const params = (entity: string) => ({ params: Promise.resolve({ entity }) });

  beforeAll(async () => {
    db = await import("../lib/db");
    lists = await import("../app/api/settings/[entity]/route");
    importer = await import("../app/api/settings/[entity]/import/route");
    layout = await import("../app/api/print-layout/route");
    mine = await import("../app/api/account/rx-language/route");
    licA = (await db.rawPrisma.license.create({ data: { clinicName: `Lang A ${stamp}` } })).id;
    licB = (await db.rawPrisma.license.create({ data: { clinicName: `Lang B ${stamp}` } })).id;
    const mk = (licenseId: number, name: string, userType: "admin" | "doctor" | "staff", extra: Record<string, unknown> = {}) =>
      db.rawPrisma.user.create({ data: { licenseId, username: `${name}${stamp}`, password: "x", firstName: name, lastName: "L", userType, ...extra } });
    const admin = await mk(licA, "langadmin", "admin");
    const doc = await mk(licA, "langdoc", "doctor");
    const staff = await mk(licA, "langstaff", "staff", { doctorId: doc.id });
    const otherDoc = await mk(licB, "langdocb", "doctor");
    users.admin = { id: admin.id, userType: "admin" };
    users.doc = { id: doc.id, userType: "doctor" };
    users.staff = { id: staff.id, userType: "staff", doctorId: doc.id };
    users.otherDoc = { id: otherDoc.id, userType: "doctor" };
    users.superadmin = { id: 0, userType: "superadmin" };
  });
  afterAll(async () => {
    await db.rawPrisma.$disconnect();
  });

  it("ships English doses, meals and durations only", async () => {
    const sets = {
      medicineDosage: ["1+0+1", "1+1+1", "0+0+1", "As needed"],
      medicineMeal: ["After Meal", "Before Meal", "With Meal", "Empty Stomach", "At Bedtime"],
      medicineDuration: ["Once", "7 days", "1 month", "Continue"],
    } as const;
    // The Bangla set the dental app shipped is gone
    expect(await db.rawPrisma.medicineMeal.count({ where: { name: { in: ["খাবার পরে", "খাবার আগে"] } } })).toBe(0);
    for (const [model, en] of Object.entries(sets)) {
      const rows: { name: string; language: string }[] = await (db.rawPrisma as any)[model].findMany({ where: { name: { in: [...en] } } });
      expect(rows.filter((r) => r.language === "en").map((r) => r.name).sort()).toEqual([...en].sort());
    }
  });

  it("doctors write in English; Bangla can't be picked", async () => {
    expect((await call("staff", () => mine.GET())).body.rxLanguage).toBe("en");
    const set = (who: string, body: unknown) => call(who, () => layout.PUT(req("/api/print-layout", "PUT", body)));
    expect((await set("doc", { rxLanguage: "bn" })).status).toBe(400);
    expect((await set("staff", { rxLanguage: "en" })).status).toBe(403);
    expect((await set("admin", { doctorId: users.doc.id, rxLanguage: "en" })).status).toBe(200);
    expect((await set("admin", { doctorId: users.otherDoc.id, rxLanguage: "en" })).status).toBe(404);
    const got = await call("admin", () => layout.GET(req(`/api/print-layout?doctorId=${users.doc.id}`, "GET")));
    expect(got.body.rxLanguage).toBe("en");
  });

  it("imports the advice file: both languages, with groups, and nothing twice on a second import", async () => {
    const { CsvReader } = await import("../lib/csv-stream");
    const reader = new CsvReader();
    const lines = [...reader.feed(readFileSync(join(process.cwd(), "docs/doctor-reference/advice.csv"), "utf8")), ...reader.end()];
    expect(lines[0]).toEqual(["name", "category", "language"]);
    const rows = lines.slice(1).map((r) => ({ name: r[0], category: r[1], language: r[2] }));
    expect(rows.filter((r) => r.language === "English")).toHaveLength(25);
    expect(rows.filter((r) => r.language === "Bangla")).toHaveLength(25);

    const imp = (who: string, entity: string, body: unknown) => call(who, () => importer.POST(req(`/api/settings/${entity}/import`, "POST", body), params(entity)), null);
    expect((await imp("admin", "suggestions", { rows })).status).toBe(403);
    const first = await imp("superadmin", "suggestions", { rows });
    expect(first.status).toBe(200);
    expect(first.body.added + first.body.skipped + first.body.updated).toBe(50);
    expect(await db.rawPrisma.suggestion.findFirst({ where: { name: "ধূমপান করবেন না", licenseId: null } })).toMatchObject({ language: "bn", type: "lifestyle" });
    expect(await db.rawPrisma.suggestion.findFirst({ where: { name: "Do not smoke", licenseId: null } })).toMatchObject({ language: "en", type: "lifestyle" });
    expect((await imp("superadmin", "suggestions", { rows })).body).toMatchObject({ added: 0, updated: 0, skipped: 50 });

    expect((await imp("superadmin", "medicine-meals", { rows: [{ name: "After lunch", language: "French" }] })).status).toBe(400);
    const meals = await imp("superadmin", "medicine-meals", { rows: [{ name: `দুপুরে ${stamp}` }, { name: `At noon ${stamp}`, language: "English" }] });
    expect(meals.body).toMatchObject({ added: 2 });
    expect(await db.rawPrisma.medicineMeal.findFirst({ where: { name: `দুপুরে ${stamp}` } })).toMatchObject({ language: "bn" });
  });
});
