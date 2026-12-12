/**
 * The medicine database: reading the file, importing it (replacing the list), searching, and who
 * may do what. Run against a throwaway database only:
 * TEST_DATABASE_URL=postgresql://.../dental_test npm test
 */
import { describe, it, expect, beforeAll, afterAll, jest } from "@jest/globals";
import { gzipSync } from "node:zlib";
import { NextRequest } from "next/server";

const dbUrl = process.env.TEST_DATABASE_URL;
const run = dbUrl && /scratch|test/.test(dbUrl) ? describe : describe.skip;

let signedIn: Record<string, unknown> | null = null;
jest.mock("../lib/auth", () => ({ auth: async () => (signedIn ? { user: signedIn } : null) }));

describe("reading CSV a piece at a time", () => {
  it("handles quotes, doubled quotes, line breaks inside fields, CRLF and a byte-order mark, however it is cut", async () => {
    const { CsvReader } = await import("../lib/csv-stream");
    const text = '﻿a,b,c\r\n1,"two, with comma","line one\nline two"\n"say ""hi""",,last\nno,newline,at end';
    const want = [["a", "b", "c"], ["1", "two, with comma", "line one\nline two"], ['say "hi"', "", "last"], ["no", "newline", "at end"]];
    for (const size of [1, 2, 3, 7, 1000]) {
      const r = new CsvReader();
      const rows: string[][] = [];
      for (let i = 0; i < text.length; i += size) rows.push(...r.feed(text.slice(i, i + size)));
      rows.push(...r.end());
      expect([size, rows]).toEqual([size, want]);
    }
  });
});

run("medicine database (database)", () => {
  let db: typeof import("../lib/db");
  let lib: typeof import("../lib/medicine-db");
  let admin: typeof import("../app/api/superadmin/medicine-db/route");
  let one: typeof import("../app/api/superadmin/medicine-db/[id]/route");
  let search: typeof import("../app/api/medicine-db/route");
  let details: typeof import("../app/api/medicine-db/[id]/route");
  const superAdmin = { id: 0, userType: "superadmin", licenseId: null };
  let indexEtag = "";
  const doctor = { id: 5, userType: "doctor", licenseId: 1, activeChamberId: 1 };
  const params = (id: number) => ({ params: Promise.resolve({ id: String(id) }) });
  const json = async (res: Response) => ({ status: res.status, body: await res.json() });
  const get = (url: string) => new NextRequest(`http://localhost${url}`);

  const header = "brand_name,full_name,generic_name,strength,dosage_form,manufacturer,price_bdt,pack_size,Indications,Adult Dose,Child Dose,Renal Dose,Administration,Contra Indications,Precautions,Pregnancy-Lactation,Interactions,Adverse Effects,Mechanism of Action,Note,available_as";
  const line = (brand: string, strength: string, form: string, generic: string, maker: string, price: string) =>
    `${brand},${brand} ${strength} ${form},${generic},${strength},${form},${maker},${price},10's pack,"${brand} is used for:\nPain, fever","Adult: 1 tablet\nevery 6 hours",,,,None,,,,"Nausea, rash",Works,"Note ""x""",`;
  const fileA = [header, line("Napa", "500mg", "Tablet", "Paracetamol", "Beximco Pharmaceuticals Ltd.", "1.20"), line("Ace", "500mg", "Tablet", "Paracetamol", "Square Pharmaceuticals PLC", "1.20"), line("Napa Extra", "500mg+65mg", "Tablet", "Paracetamol + Caffeine", "Beximco Pharmaceuticals Ltd.", "2.5075.00"), line("Zimax", "500mg", "Tablet", "Azithromycin", "Square Pharmaceuticals PLC", "35"), line("Napa", "120mg/5ml", "Syrup", "Paracetamol", "Beximco Pharmaceuticals Ltd.", "20"), line("Napa", "500 mg", "Suppository", "Paracetamol", "Beximco Pharmaceuticals Ltd.", "5")].join("\n");

  /** Upload a file in pieces, as the page does, and load it. */
  const importFile = async (text: string, pieces = 3) => {
    signedIn = superAdmin;
    const started = await json(await admin.POST(new NextRequest("http://localhost/api", { method: "POST", body: JSON.stringify({ fileName: "test.csv" }) })));
    expect(started.status).toBe(201);
    const id = started.body.id;
    const gz = gzipSync(Buffer.from(text, "utf8"));
    const size = Math.ceil(gz.length / pieces);
    for (let offset = 0; offset < gz.length; offset += size) {
      const put = () => one.PUT(new NextRequest(`http://localhost/api?offset=${offset}`, { method: "PUT", body: gz.subarray(offset, offset + size) }), params(id));
      expect((await put()).status).toBe(200);
      // The same piece again (a retry) is not added twice
      expect((await put()).status).toBe(200);
    }
    await db.rawPrisma.drugImport.update({ where: { id }, data: { status: "running" } });
    await lib.runImport(id);
    return db.rawPrisma.drugImport.findUniqueOrThrow({ where: { id } });
  };

  beforeAll(async () => {
    db = await import("../lib/db");
    lib = await import("../lib/medicine-db");
    admin = await import("../app/api/superadmin/medicine-db/route");
    one = await import("../app/api/superadmin/medicine-db/[id]/route");
    search = await import("../app/api/medicine-db/route");
    details = await import("../app/api/medicine-db/[id]/route");
    await db.rawPrisma.drugBrand.deleteMany();
    await db.rawPrisma.drugImport.deleteMany();
  });
  afterAll(async () => {
    await db.rawPrisma.$disconnect();
  });

  it("only the super admin imports; clinics can't start one", async () => {
    signedIn = doctor;
    expect((await admin.GET()).status).toBe(403);
    expect((await admin.POST(new NextRequest("http://localhost/api", { method: "POST", body: "{}" }))).status).toBe(403);
    signedIn = { id: 1, userType: "admin", licenseId: 1 };
    expect((await admin.POST(new NextRequest("http://localhost/api", { method: "POST", body: "{}" }))).status).toBe(403);
    signedIn = { ...superAdmin, platformRole: "finance" };
    expect((await admin.POST(new NextRequest("http://localhost/api", { method: "POST", body: "{}" }))).status).toBe(403);
  });

  it("imports the file with its fields exactly as given", async () => {
    const done = await importFile(fileA);
    expect(done).toMatchObject({ status: "done", rowCount: 6 });
    const status = await json(await admin.GET());
    expect(status.body.current).toMatchObject({ rowCount: 6, generics: 3, manufacturers: 2 });
    const napa = await db.rawPrisma.drugBrand.findFirstOrThrow({ where: { fullName: "Napa 500mg Tablet" } });
    expect(napa).toMatchObject({ brandName: "Napa", genericName: "Paracetamol", strength: "500mg", dosageForm: "Tablet", priceBdt: "1.20", packSize: "10's pack", indications: "Napa is used for:\nPain, fever", adultDose: "Adult: 1 tablet\nevery 6 hours", childDose: "", note: 'Note "x"', availableAs: "" });
    // A price the file has stuck together stays as the file has it
    expect((await db.rawPrisma.drugBrand.findFirstOrThrow({ where: { brandName: "Napa Extra" } })).priceBdt).toBe("2.5075.00");
  });

  it("every signed-in user searches it; names starting with what was typed come first", async () => {
    signedIn = doctor;
    const names = async (url: string) => (await json(await search.GET(get(url)))).body.map((r: any) => r.fullName);
    expect(await names("/api/medicine-db?q=napa tablet")).toEqual(["Napa 500mg Tablet", "Napa Extra 500mg+65mg Tablet"]);
    expect(await names("/api/medicine-db?q=paracetamol tab")).toEqual(["Ace 500mg Tablet", "Napa 500mg Tablet", "Napa Extra 500mg+65mg Tablet"]);
    expect(await names("/api/medicine-db?q=square 500")).toEqual(["Ace 500mg Tablet", "Zimax 500mg Tablet"]);
    expect(await names("/api/medicine-db?q=100%25")).toEqual([]);
    expect(await names("/api/medicine-db?q=")).toEqual([]);
    // Same generic: every brand of exactly that generic
    expect(await names("/api/medicine-db?generic=paracetamol")).toEqual(["Ace 500mg Tablet", "Napa 120mg/5ml Syrup", "Napa 500 mg Suppository", "Napa 500mg Tablet"]);
    // With a strength: only that strength ("500 mg" is "500mg"), the same form first
    expect(await names("/api/medicine-db?generic=Paracetamol&strength=500mg&form=Tablet")).toEqual(["Ace 500mg Tablet", "Napa 500mg Tablet", "Napa 500 mg Suppository"]);
    expect(await names("/api/medicine-db?generic=Paracetamol&strength=120mg/5ml&form=Syrup")).toEqual(["Napa 120mg/5ml Syrup"]);
    const id = (await json(await search.GET(get("/api/medicine-db?q=zimax")))).body[0].id;
    const full = await json(await details.GET(get("/api"), params(id)));
    expect(full.body).toMatchObject({ fullName: "Zimax 500mg Tablet", adverseEffects: "Nausea, rash", mechanismOfAction: "Works" });
    expect(full.body.importId).toBeUndefined();
    signedIn = null;
    expect((await search.GET(get("/api/medicine-db?q=napa"))).status).toBe(401);
  });

  it("the browser's copy: same results as the server, and re-downloaded only after a new import", async () => {
    signedIn = doctor;
    const route = await import("../app/api/medicine-db/index/route");
    const { unpack, searchIndex, sameGenericInIndex } = await import("../lib/medicine-index");
    const res = await route.GET(get("/api/medicine-db/index"));
    expect(res.status).toBe(200);
    const etag = res.headers.get("ETag")!;
    const index = unpack(await res.json());
    expect(index.entries).toHaveLength(6);
    const server = async (url: string) => (await json(await search.GET(get(url)))).body.map((r: any) => r.fullName);
    for (const q of ["napa", "napa tablet", "paracetamol tab", "square 500", "PARA", "zzz"]) {
      expect([q, searchIndex(index, q, 20).map((r) => r.fullName)]).toEqual([q, await server(`/api/medicine-db?q=${encodeURIComponent(q)}`)]);
    }
    const napa = index.entries.find((e) => e.fullName === "Napa 500mg Tablet")!;
    expect(sameGenericInIndex(index, napa).map((r) => r.fullName)).toEqual(await server("/api/medicine-db?generic=Paracetamol&strength=500mg&form=Tablet"));
    // No prices or clinical text in the browser's copy
    expect(JSON.stringify(index.entries[0])).not.toMatch(/1\.20|used for/);
    // Asked again with what it has: nothing to download
    const again = await route.GET(new NextRequest("http://localhost/api/medicine-db/index", { headers: { "If-None-Match": etag } }));
    expect(again.status).toBe(304);
    signedIn = null;
    expect((await route.GET(get("/api/medicine-db/index"))).status).toBe(401);
    signedIn = doctor;
    indexEtag = etag;
  });

  it("a newer file replaces the whole list", async () => {
    const fileB = [header, line("Napa", "500mg", "Tablet", "Paracetamol", "Beximco Pharmaceuticals Ltd.", "1.50"), line("Seclo", "20mg", "Capsule", "Omeprazole", "Square Pharmaceuticals PLC", "6")].join("\r\n") + "\r\n";
    expect(await importFile(fileB, 1)).toMatchObject({ status: "done", rowCount: 2 });
    expect(await db.rawPrisma.drugBrand.count()).toBe(2);
    signedIn = doctor;
    const rows = (await json(await search.GET(get("/api/medicine-db?q=napa")))).body;
    expect(rows.map((r: any) => [r.fullName, r.priceBdt])).toEqual([["Napa 500mg Tablet", "1.50"]]);
    expect((await json(await search.GET(get("/api/medicine-db?q=zimax")))).body).toEqual([]);
    // Browsers holding the old copy are given the new one
    const route = await import("../app/api/medicine-db/index/route");
    const fresh = await route.GET(new NextRequest("http://localhost/api/medicine-db/index", { headers: { "If-None-Match": indexEtag } }));
    expect(fresh.status).toBe(200);
    expect((await fresh.json()).rows).toHaveLength(2);
  });

  it("a wrong or broken file changes nothing, and says why", async () => {
    const wrong = await importFile("name,generic\nNapa,Paracetamol\n");
    expect(wrong.status).toBe("failed");
    expect(wrong.error).toMatch(/columns are not the expected ones/);
    const short = await importFile([header, "Napa,Napa 500mg Tablet,Paracetamol"].join("\n"));
    expect(short.error).toMatch(/Row 2 has 3 columns/);
    const empty = await importFile(header + "\n");
    expect(empty.error).toMatch(/no medicines/);
    expect(await db.rawPrisma.drugBrand.count()).toBe(2);
    signedIn = superAdmin;
    const status = await json(await admin.GET());
    expect(status.body.current.rowCount).toBe(2);
    expect(status.body.latest.status).toBe("failed");
  });

  it("the guide: search by scope, form and price, browse generics and companies, and find what is related", async () => {
    const imp = await db.rawPrisma.drugImport.create({ data: { status: "done", rowCount: 7, finishedAt: new Date() } });
    const row = (brandName: string, genericName: string, strength: string, dosageForm: string, manufacturer: string, priceBdt: string, indications = "") => ({
      importId: imp.id, brandName, fullName: `${brandName} ${strength} ${dosageForm}`, genericName, strength, dosageForm, manufacturer, priceBdt, indications,
    });
    await db.rawPrisma.drugBrand.createMany({
      data: [
        row("Napa", "Paracetamol", "500mg", "Tablet", "Beximco", "1.2", "Fever, toothache"),
        row("Napa", "Paracetamol", "120mg/5ml", "Syrup", "Beximco", "35"),
        row("Ace", "Paracetamol", "500 mg", "Tablet", "Square", "0.8", "Fever and pain"),
        row("Fast", "Paracetamol", "500mg", "Tablet", "Acme", "", "Fever"),
        row("Napa Extra", "Paracetamol + Caffeine", "500mg + 65mg", "Tablet", "Beximco", "2.5", "Headache"),
        row("Moxacil", "Amoxicillin", "500mg", "Capsule", "Square", "7", "Dental abscess"),
        row("Paracet-like", "Paracetamolum Novum", "1g", "Tablet", "Acme", "9"),
      ],
    });
    const names = (rows: { fullName: string }[]) => rows.map((r) => r.fullName);

    // Scope: "square" as a company only; "toothache" only in what it is used for
    expect(names((await lib.findDrugs({ q: "square", scope: "company" })).rows).sort()).toEqual(["Ace 500 mg Tablet", "Moxacil 500mg Capsule"]);
    expect(names((await lib.findDrugs({ q: "toothache", scope: "use" })).rows)).toEqual(["Napa 500mg Tablet"]);
    expect((await lib.findDrugs({ q: "toothache", scope: "brand" })).total).toBe(0);
    // Form filter, and price order with unpriced brands last
    const tablets = await lib.findDrugs({ q: "paracetamol", scope: "generic", form: "tablet", sort: "price-low" });
    expect(tablets.total).toBe(5);
    expect(names(tablets.rows)).toEqual(["Ace 500 mg Tablet", "Napa 500mg Tablet", "Napa Extra 500mg + 65mg Tablet", "Paracet-like 1g Tablet", "Fast 500mg Tablet"]);
    // A company's own list, and brands by first letter
    expect((await lib.findDrugs({ company: "beximco" })).total).toBe(3);
    expect(names((await lib.findDrugs({ letter: "N", sort: "name" })).rows)).toEqual(["Napa 120mg/5ml Syrup", "Napa 500mg Tablet", "Napa Extra 500mg + 65mg Tablet"]);
    // Nothing asked for is nothing found
    expect((await lib.findDrugs({})).total).toBe(0);

    const generics = await lib.listGenerics({ letter: "p" });
    expect(generics.rows).toEqual([
      { name: "Paracetamol", brands: 4, companies: 3, low: 0.8, high: 35 },
      { name: "Paracetamol + Caffeine", brands: 1, companies: 1, low: 2.5, high: 2.5 },
      { name: "Paracetamolum Novum", brands: 1, companies: 1, low: 9, high: 9 },
    ]);
    expect((await lib.listGenerics({ q: "cillin" })).rows.map((g) => g.name)).toEqual(["Amoxicillin"]);
    expect((await lib.listCompanies()).map((c) => [c.name, c.brands, c.generics])).toEqual([["Beximco", 3, 2], ["Acme", 2, 2], ["Square", 2, 2]]);
    expect((await lib.listForms()).map((f) => [f.name, f.count])).toEqual([["Tablet", 5], ["Capsule", 1], ["Syrup", 1]]);

    // Related: the combination for the single drug and the single drug for the combination, not a longer word
    expect((await lib.relatedGenerics("Paracetamol")).map((g) => g.name)).toEqual(["Paracetamol + Caffeine"]);
    expect((await lib.relatedGenerics("Paracetamol + Caffeine")).map((g) => g.name)).toEqual(["Paracetamol"]);

    const napa = (await lib.findDrugs({ q: "napa 500mg tablet", scope: "brand" })).rows.find((r) => r.brandName === "Napa")!;
    expect(names(await lib.brandFamily(napa))).toEqual(["Napa 120mg/5ml Syrup"]);
    // Same strength however it is spaced: Ace "500 mg" is a substitute for Napa "500mg"
    expect(names(await lib.sameGeneric("Paracetamol", "500mg", "Tablet")).sort()).toEqual(["Ace 500 mg Tablet", "Fast 500mg Tablet", "Napa 500mg Tablet"]);
    const overview = await lib.genericOverview("paracetamol");
    expect(overview?.brands).toHaveLength(4);
    expect(overview?.info?.indications).toBe("Fever, toothache");
    expect(await lib.drugById(napa.id)).toMatchObject({ brandName: "Napa", strength: "500mg" });
    expect(lib.priceNumber("৳ 5.02 per tab")).toBe(5.02);
    expect(lib.priceNumber("")).toBeNull();
  });
});
