import { NextRequest, NextResponse } from "next/server";
import { prisma, rawPrisma, currentLicenseId } from "@/lib/db";
import { auth } from "@/lib/auth";
import { validateBody, settingsItemSchema } from "@/lib/validations";
import { isToothMode } from "@/lib/investigations";
import { LIST_KINDS, canAddTo, canSetInvestigationPrices, type ItemScope } from "@/lib/shared-lists";
import { LANGUAGE_LISTS, DEFAULT_RX_LANGUAGE, isRxLanguage, languageOf, type RxLanguage } from "@/lib/rx-language";

/**
 * The lists behind the prescription editor (complaints, diagnoses, medicines, advice ...) and
 * inventory setup. Who may change what is set by the list's kind (src/lib/shared-lists.ts):
 * shared lists are the super admin's; clinics add private medicines, their own advice and their
 * own investigation prices; inventory lists are each clinic's own.
 *
 * `prisma` limits clinic users to their clinic (and, for medicines and advice, to the shared rows
 * plus their own). The super admin, who has no clinic, keeps the shared rows with `rawPrisma`.
 */
type Client = typeof prisma | typeof rawPrisma;
const delegates: Record<string, (c: Client) => any> = {
  "chief-complaints": (c) => c.chiefComplaint,
  "medical-history": (c) => c.systemicAlert,
  "systemic-alerts": (c) => c.systemicAlert,
  "dental-history": (c) => c.dentalHistory,
  "on-examination": (c) => c.examinationFinding,
  investigations: (c) => c.investigation,
  diagnosis: (c) => c.diagnosis,
  "treatment-plans": (c) => c.treatmentPlan,
  "treatment-plan-records-sets": (c) => c.treatmentPlanRecordsSet,
  medicines: (c) => c.medicine,
  "medicine-dosages": (c) => c.medicineDosage,
  "medicine-meals": (c) => c.medicineMeal,
  "medicine-durations": (c) => c.medicineDuration,
  suggestions: (c) => c.suggestion,
  "inventory-categories": (c) => c.inventoryCategory,
  "inventory-stores": (c) => c.inventoryStore,
  "inventory-suppliers": (c) => c.inventorySupplier,
};

type Caller = { id: number; userType: string; doctorId: number | null };

async function caller(): Promise<Caller | null> {
  const session = await auth();
  const u = session?.user as { id?: unknown; userType?: string; doctorId?: unknown } | undefined;
  if (!u?.userType) return null;
  return { id: Number(u.id), userType: u.userType, doctorId: u.doctorId ? Number(u.doctorId) : null };
}

const SHARED_ONLY = "Only the super admin can change this list. It is shared by every clinic.";
const forbidden = (error = "Forbidden") => NextResponse.json({ error }, { status: 403 });

/** Advice a user may see: the shared defaults, the clinic's own, and their own (or their doctor's). */
function adviceVisibleTo(user: Caller) {
  if (user.userType === "admin") return {};
  const doctorId = user.userType === "doctor" ? user.id : user.doctorId;
  return { OR: [{ doctorId: null }, ...(doctorId ? [{ doctorId }] : [])] };
}

/**
 * Dose, meal, duration and advice lists: everyone in a clinic sees only their prescription
 * language (a doctor's or admin's own, a staff member's doctor's). The super admin sees both.
 */
async function languageOfUser(user: Caller): Promise<RxLanguage> {
  const whose = user.userType !== "doctor" && user.userType !== "admin" && user.doctorId ? user.doctorId : user.id;
  const row = await rawPrisma.user.findUnique({ where: { id: whose }, select: { rxLanguage: true } });
  return isRxLanguage(row?.rxLanguage) ? row.rxLanguage : DEFAULT_RX_LANGUAGE;
}

/** Whose an item is and whether this user may delete it. */
function describe(entity: string, item: { licenseId?: number | null; doctorId?: number | null }, user: Caller): { scope: ItemScope; canEdit: boolean } {
  const kind = LIST_KINDS[entity];
  if (user.userType === "superadmin") return { scope: "shared", canEdit: kind !== "clinic" };
  if (kind === "clinic") return { scope: "clinic", canEdit: user.userType === "admin" || user.userType === "doctor" };
  if (kind === "shared" || !item.licenseId) return { scope: "shared", canEdit: false };
  if (kind === "sharedWithClinic") return { scope: "clinic", canEdit: user.userType === "admin" || user.userType === "doctor" };
  // Advice: the clinic's own (no doctor), or a doctor's own
  if (!item.doctorId) return { scope: "clinic", canEdit: user.userType === "admin" };
  const mine = item.doctorId === user.id;
  return { scope: mine ? "mine" : "doctor", canEdit: mine || user.userType === "admin" };
}

export async function GET(_req: NextRequest, props: { params: Promise<{ entity: string }> }) {
  const { entity } = await props.params;
  const user = await caller();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const kind = LIST_KINDS[entity];
  if (!kind) return NextResponse.json({ error: "Invalid entity" }, { status: 400 });

  // The super admin keeps the shared rows and has no clinic lists
  if (user.userType === "superadmin") {
    if (kind === "clinic") return forbidden();
    const where = kind === "sharedWithClinic" ? { licenseId: null } : kind === "sharedWithDoctor" ? { licenseId: null, doctorId: null } : {};
    const rows = await delegates[entity](rawPrisma).findMany({ where, orderBy: { id: "asc" } });
    return NextResponse.json(rows.map((r: any) => ({ ...r, ...describe(entity, r, user) })));
  }

  const where: Record<string, unknown> = kind === "sharedWithDoctor" ? adviceVisibleTo(user) : {};
  if (LANGUAGE_LISTS.includes(entity)) where.language = await languageOfUser(user);
  const rows = await delegates[entity](prisma).findMany({ where, orderBy: { id: "asc" } });

  // Investigations: each clinic's own price and whether it does the test itself
  if (entity === "investigations") {
    const prices = new Map((await prisma.investigationPrice.findMany()).map((p) => [p.investigationId, p]));
    return NextResponse.json(
      rows.map((r: any) => ({
        ...r,
        inChamber: prices.get(r.id)?.inChamber ?? false,
        price: prices.get(r.id)?.price ?? 0,
        ...describe(entity, r, user),
      }))
    );
  }
  return NextResponse.json(rows.map((r: any) => ({ ...r, ...describe(entity, r, user) })));
}

export async function POST(req: NextRequest, props: { params: Promise<{ entity: string }> }) {
  const { entity } = await props.params;
  const user = await caller();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const kind = LIST_KINDS[entity];
  if (!kind) return NextResponse.json({ error: "Invalid entity" }, { status: 400 });
  if (!canAddTo(entity, user.userType)) return forbidden(kind === "shared" ? SHARED_ONLY : "Forbidden");

  const body = await req.json().catch(() => ({}));
  const validation = validateBody(settingsItemSchema, body);
  if (!validation.success) return NextResponse.json({ error: validation.error }, { status: 400 });
  const validData = validation.data;

  const superAdmin = user.userType === "superadmin";
  const client: Client = superAdmin ? rawPrisma : prisma;
  const model = delegates[entity](client);

  try {
    const name = validData.name.trim().replace(/\s+/g, " ");
    // Dose, meal, duration and advice are kept per language. In a clinic, the user's prescription
    // language; the super admin chooses, else the language it's written in.
    const language = !LANGUAGE_LISTS.includes(entity)
      ? null
      : !superAdmin
        ? await languageOfUser(user)
        : isRxLanguage(body.language) ? body.language : languageOf(name);
    // Refuse a name already in the list this user sees (ignoring case). Entries that also
    // have a type or company only clash when that matches too.
    const duplicateWhere: any = { name: { equals: name, mode: "insensitive" } };
    if (["suggestions", "treatment-plan-records-sets"].includes(entity) && validData.type) {
      duplicateWhere.type = { equals: validData.type, mode: "insensitive" };
    }
    if (language) duplicateWhere.language = language;
    if (entity === "medicines") {
      duplicateWhere.company = body.company?.trim() ? { equals: body.company.trim(), mode: "insensitive" } : null;
    }
    if (superAdmin && kind === "sharedWithClinic") duplicateWhere.licenseId = null;
    if (superAdmin && kind === "sharedWithDoctor") Object.assign(duplicateWhere, { licenseId: null, doctorId: null });
    if (!superAdmin && kind === "sharedWithDoctor") duplicateWhere.AND = [adviceVisibleTo(user)];
    const existing = await model.findFirst({ where: duplicateWhere });
    if (existing) {
      return NextResponse.json({ error: `"${existing.name}" is already in the list`, existing }, { status: 409 });
    }

    const createData: any = { name };
    if (language) createData.language = language;
    if (validData.type) createData.type = validData.type;
    if (typeof body.category === "string" && body.category.trim()) createData.category = body.category.trim().slice(0, 80);
    if (body.phone) createData.phone = body.phone;
    if (body.email) createData.email = body.email;
    if (body.address) createData.address = body.address;
    if (body.genericName) createData.genericName = body.genericName;
    if (body.company) createData.company = body.company;
    if (entity === "investigations" && isToothMode(body.toothMode)) createData.toothMode = body.toothMode;
    // A doctor's advice is their own; an admin's is the clinic's (the database client adds the clinic)
    if (entity === "suggestions" && user.userType === "doctor") createData.doctorId = user.id;

    const item = await model.create({ data: createData });
    return NextResponse.json({ ...item, ...describe(entity, item, user) }, { status: 201 });
  } catch (err) {
    console.error(`Failed to create ${entity} item:`, err);
    return NextResponse.json({ error: `Failed to create ${entity} item` }, { status: 500 });
  }
}

/**
 * Investigations only. The super admin sets whether the prescription editor asks for teeth or a
 * jaw (shared); a clinic sets whether it does the test itself and its price (its own).
 */
export async function PATCH(req: NextRequest, props: { params: Promise<{ entity: string }> }) {
  const { entity } = await props.params;
  const user = await caller();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (entity !== "investigations") return NextResponse.json({ error: "Invalid entity" }, { status: 400 });

  const body = await req.json().catch(() => null);
  const id = Number(body?.id);
  if (!Number.isInteger(id)) return NextResponse.json({ error: "id is required" }, { status: 400 });
  const investigation = await rawPrisma.investigation.findUnique({ where: { id } });
  if (!investigation) return NextResponse.json({ error: "Investigation not found" }, { status: 404 });

  if (body?.toothMode !== undefined) {
    if (user.userType !== "superadmin") return forbidden(SHARED_ONLY);
    if (!isToothMode(body.toothMode)) return NextResponse.json({ error: "Invalid toothMode" }, { status: 400 });
    const item = await rawPrisma.investigation.update({ where: { id }, data: { toothMode: body.toothMode } });
    return NextResponse.json(item);
  }

  const data: { inChamber?: boolean; price?: number } = {};
  if (body?.inChamber !== undefined) {
    if (typeof body.inChamber !== "boolean") {
      return NextResponse.json({ error: "inChamber must be true or false" }, { status: 400 });
    }
    data.inChamber = body.inChamber;
  }
  if (body?.price !== undefined) {
    const price = parsePrice(body.price);
    if (price === null) return NextResponse.json({ error: "Price must be a number from 0 upwards" }, { status: 400 });
    data.price = price;
  }
  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: "A field to change is required" }, { status: 400 });
  }
  if (!canSetInvestigationPrices(user.userType)) {
    return forbidden(user.userType === "superadmin" ? "Each clinic sets its own investigation prices." : "Forbidden");
  }

  const licenseId = await currentLicenseId();
  const price = await prisma.investigationPrice.upsert({
    where: { licenseId_investigationId: { licenseId, investigationId: id } },
    update: data,
    create: { investigationId: id, ...data },
  });
  return NextResponse.json({ ...investigation, inChamber: price.inChamber, price: price.price });
}

function parsePrice(value: unknown): number | null {
  const n = typeof value === "string" ? parseFloat(value) : value;
  if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || n > 9999999) return null;
  return Math.round(n * 100) / 100;
}

export async function DELETE(req: NextRequest, props: { params: Promise<{ entity: string }> }) {
  const { entity } = await props.params;
  const user = await caller();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const kind = LIST_KINDS[entity];
  if (!kind) return NextResponse.json({ error: "Invalid entity" }, { status: 400 });

  const itemId = parseInt(new URL(req.url).searchParams.get("id") ?? "");
  if (!Number.isInteger(itemId)) return NextResponse.json({ error: "ID is required" }, { status: 400 });

  try {
    if (user.userType === "superadmin") {
      if (kind === "clinic") return forbidden();
      // Only the shared rows; a clinic's private rows are the clinic's
      const where =
        kind === "sharedWithClinic" ? { id: itemId, licenseId: null } :
        kind === "sharedWithDoctor" ? { id: itemId, licenseId: null, doctorId: null } : { id: itemId };
      const { count } = await delegates[entity](rawPrisma).deleteMany({ where });
      if (count === 0) return NextResponse.json({ error: "Not found" }, { status: 404 });
    } else {
      if (kind === "shared") return forbidden(SHARED_ONLY);
      if (!["admin", "doctor"].includes(user.userType)) return forbidden();
      // The database client limits this to the clinic's own rows; a doctor deletes only their own advice
      const where = kind === "sharedWithDoctor" && user.userType === "doctor" ? { id: itemId, doctorId: user.id } : { id: itemId };
      const { count } = await delegates[entity](prisma).deleteMany({ where });
      if (count === 0) {
        const shared = kind !== "clinic" && (await delegates[entity](rawPrisma).findFirst({ where: { id: itemId, licenseId: null } }));
        return shared ? forbidden(SHARED_ONLY) : NextResponse.json({ error: "Not found" }, { status: 404 });
      }
    }
  } catch (err: any) {
    // P2003: still referenced (e.g. a category with stock items)
    if (err?.code === "P2003") {
      return NextResponse.json({ error: "This item is in use and can't be deleted. Move or remove what uses it first." }, { status: 409 });
    }
    throw err;
  }
  // Prescriptions keep their own copy of option names, so past records are unaffected.
  return NextResponse.json({ success: true });
}
