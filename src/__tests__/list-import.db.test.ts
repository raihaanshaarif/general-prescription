/**
 * Importing names into a shared list from a CSV, with the real chief complaints file.
 * Run against a throwaway database only: TEST_DATABASE_URL=postgresql://.../dental_test npm test
 */
import { describe, it, expect, beforeAll, afterAll, jest } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { NextRequest } from "next/server";

const dbUrl = process.env.TEST_DATABASE_URL;
const run = dbUrl && /scratch|test/.test(dbUrl) ? describe : describe.skip;

let signedIn: Record<string, unknown> | null = null;
jest.mock("../lib/auth", () => ({ auth: async () => (signedIn ? { user: signedIn } : null) }));

run("importing a shared list (database)", () => {
  let db: typeof import("../lib/db");
  let route: typeof import("../app/api/settings/[entity]/import/route");
  let rows: { name: string; category: string }[] = [];
  const post = async (entity: string, body: unknown) => {
    const res = await route.POST(new NextRequest("http://localhost/api", { method: "POST", body: JSON.stringify(body) }), { params: Promise.resolve({ entity }) });
    return { status: res.status, body: await res.json() };
  };

  beforeAll(async () => {
    db = await import("../lib/db");
    route = await import("../app/api/settings/[entity]/import/route");
    const { CsvReader } = await import("../lib/csv-stream");
    const reader = new CsvReader();
    const lines = [...reader.feed(readFileSync(join(process.cwd(), "docs/doctor-reference/chief-complaints.csv"), "utf8")), ...reader.end()];
    expect(lines[0]).toEqual(["name", "category"]);
    rows = lines.slice(1).map((r) => ({ name: r[0], category: r[1] }));
    await db.rawPrisma.chiefComplaint.deleteMany();
  });
  afterAll(async () => {
    await db.rawPrisma.$disconnect();
  });

  it("the file has 114 complaints in 14 groups, none twice", () => {
    expect(rows).toHaveLength(114);
    expect(new Set(rows.map((r) => r.name.toLowerCase())).size).toBe(114);
    expect(new Set(rows.map((r) => r.category)).size).toBe(14);
    expect(rows.every((r) => r.category)).toBe(true);
  });

  it("only the super admin imports, and only into the lists that take a file", async () => {
    signedIn = { id: 1, userType: "admin", licenseId: 1 };
    expect((await post("chief-complaints", { rows })).status).toBe(403);
    signedIn = { id: 0, userType: "superadmin", licenseId: null };
    expect((await post("medicines", { rows })).status).toBe(400);
    expect((await post("chief-complaints", { rows: [] })).status).toBe(400);
  });

  it("adds what is new with its group; a name already there takes the file's group and is not added twice", async () => {
    signedIn = { id: 0, userType: "superadmin", licenseId: null };
    await db.rawPrisma.chiefComplaint.create({ data: { name: "toothache" } });
    expect((await post("chief-complaints", { rows })).body).toEqual({ added: 113, updated: 1, skipped: 0 });
    expect(await db.rawPrisma.chiefComplaint.findFirst({ where: { name: "toothache" } })).toMatchObject({ category: "Pain" });
    expect(await db.rawPrisma.chiefComplaint.findFirst({ where: { name: "Bleeding gums" } })).toMatchObject({ category: "Gums" });
    // Again, with one new name twice and a blank: nothing doubles
    expect((await post("chief-complaints", { rows: [...rows, { name: "  Numb   lip " }, { name: "numb lip" }, { name: "" }] })).body).toEqual({ added: 1, updated: 0, skipped: 114 });
    expect(await db.rawPrisma.chiefComplaint.count()).toBe(115);
    // A file without groups leaves the groups alone
    expect((await post("chief-complaints", { rows: [{ name: "Toothache" }] })).body).toEqual({ added: 0, updated: 0, skipped: 1 });
    expect((await db.rawPrisma.chiefComplaint.findFirst({ where: { name: "toothache" } }))?.category).toBe("Pain");
  });

  it("the other lists take a file too: on examination, medical history, dental history, investigations", async () => {
    signedIn = { id: 0, userType: "superadmin", licenseId: null };
    const stamp = Date.now();
    for (const [entity, table] of [["on-examination", "examinationFinding"], ["medical-history", "systemicAlert"], ["dental-history", "dentalHistory"], ["investigations", "investigation"]] as const) {
      const r = await post(entity, { rows: [{ name: `Item ${stamp}`, category: "Group A" }, { name: `Other ${stamp}` }] });
      expect([entity, r.body]).toEqual([entity, { added: 2, updated: 0, skipped: 0 }]);
      const saved = await (db.rawPrisma[table] as unknown as typeof db.rawPrisma.chiefComplaint).findFirst({ where: { name: `Item ${stamp}` } });
      expect([entity, saved?.category]).toEqual([entity, "Group A"]);
    }
    // An imported investigation asks for no teeth until the super admin says otherwise
    expect((await db.rawPrisma.investigation.findFirst({ where: { name: `Item ${stamp}` } }))?.toothMode).toBe("none");
    // The findings the editor always offered are still there
    expect(await db.rawPrisma.examinationFinding.findFirst({ where: { name: "Tender on percussion (TOP)" } })).not.toBeNull();
  });
});
