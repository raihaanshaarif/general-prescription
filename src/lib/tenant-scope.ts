import { Prisma } from "@prisma/client";

/**
 * Keeps every clinic (license) to its own data.
 *
 * Each table below holds one clinic's records and has a licenseId column. The database client
 * runs every query on them through scopeQuery(), which
 *   - adds `licenseId = <current clinic>` to every read, update and delete, so another clinic's
 *     row is simply not found;
 *   - stamps the current clinic on every row it creates, and never lets an update move a row
 *     to another clinic;
 *   - refuses nested writes into clinic tables (the app makes none), so nothing slips past the stamp.
 * A write that points at another clinic's row (a patient, chamber, doctor ...) is refused by the
 * database itself: a trigger on every clinic table compares the two rows' licenses, inside the same
 * transaction (migration 20261203100000_clinic_isolation).
 * Tables not listed (medicines, diagnoses and the other shared lists, licenses, rate limits)
 * are shared by every clinic and pass through untouched.
 */
export const CLINIC_MODELS = new Set<string>([
  "User", "Chamber", "DoctorChamber", "StaffChamber", "Patient", "Appointment", "AppointmentLog",
  "Prescription", "PrescriptionShare", "PrescriptionTemplate", "PatientLedger", "Bill",
  "PaymentTransaction", "BillAdjustment", "WriteOff", "LedgerAudit", "InventoryCategory",
  "InventoryStore", "InventorySupplier", "InventoryItem", "StockIssued", "Expense", "LabCase",
  "LabVendor", "LabVendorPrice", "LabCaseEvent", "LabPayment", "LabPaymentAllocation", "AuditLog", "RecordVersion", "Settings", "InvestigationPrice",
]);

/**
 * Shared lists a clinic may add its own private rows to (medicines, advice). A clinic reads the
 * shared rows (licenseId empty) and its own, and can only change or delete its own. The super
 * admin keeps the shared rows through the unguarded client.
 */
export const SHARED_WITH_OWN_MODELS = new Set<string>(["Medicine", "Suggestion"]);

/** Thrown when a query on clinic data runs with no clinic known (no session, or the super admin). */
export class NoClinicError extends Error {
  constructor() {
    super("No clinic for this request: clinic data can only be read or written by a clinic's own users");
    this.name = "NoClinicError";
  }
}

/** Thrown when a write tries to create or change clinic records nested inside another write. */
export class CrossClinicError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CrossClinicError";
  }
}

type Field = { name: string; kind: string; type: string; relationFromFields?: readonly string[] };

// Read on first use, not when the module loads: middleware imports this module on the edge
// runtime, where the model metadata may be missing, and never runs a query there.
let fieldsByModel: Map<string, Map<string, Field>> | null = null;
const modelFields = {
  get(model: string) {
    fieldsByModel ??= new Map(
      Prisma.dmmf.datamodel.models.map((m) => [m.name, new Map(m.fields.map((f) => [f.name, f as Field]))])
    );
    return fieldsByModel.get(model);
  },
};

const READS_AND_FILTERED_WRITES = new Set([
  "findUnique", "findUniqueOrThrow", "findFirst", "findFirstOrThrow", "findMany", "count", "aggregate",
  "groupBy", "update", "updateMany", "updateManyAndReturn", "delete", "deleteMany", "upsert",
]);

type Data = Record<string, unknown>;

const isRelationField = (model: string, key: string) => modelFields.get(model)?.get(key)?.kind === "object";

/**
 * Refuses nested writes into clinic tables. The app makes none; refusing them means a new one
 * can't create rows without the clinic stamp. Connecting by id is fine: the database checks the
 * connected row is the same clinic's.
 */
function refuseNestedWrites(model: string, data: Data) {
  for (const [key, value] of Object.entries(data)) {
    if (!isRelationField(model, key) || !value || typeof value !== "object") continue;
    const target = modelFields.get(model)!.get(key)!.type;
    if (!CLINIC_MODELS.has(target)) continue;
    for (const op of Object.keys(value as Data)) {
      if (!["connect", "disconnect", "set"].includes(op)) {
        throw new CrossClinicError(`Nested "${op}" into ${target} from ${model} is not allowed; write ${target} on its own`);
      }
    }
  }
}

/**
 * Refuses reading clinic rows through a shared table (an investigation's prices, a license's
 * patients): only the query's own table is limited to the clinic, so rows included from a shared
 * table would come from every clinic. Read the clinic table on its own instead.
 */
export function refuseClinicIncludes(model: string, args: Data | undefined) {
  if (!args) return;
  const relationsOf = (shape: unknown): string[] =>
    shape && typeof shape === "object" ? Object.keys(shape as Data).filter((k) => isRelationField(model, k)) : [];
  const countShape = (shape: unknown) => {
    const c = (shape as Data | undefined)?._count;
    return c && typeof c === "object" ? ((c as Data).select as Data | undefined) : undefined;
  };
  const named = [
    ...relationsOf(args.include), ...relationsOf(args.select),
    ...relationsOf(countShape(args.include)), ...relationsOf(countShape(args.select)),
  ];
  for (const key of named) {
    const target = modelFields.get(model)!.get(key)!.type;
    if (CLINIC_MODELS.has(target)) {
      throw new CrossClinicError(`Reading ${target} through ${model}.${key} would mix clinics; read ${target} on its own`);
    }
  }
}

/** A new row's data with the clinic stamped on it, in the form Prisma expects for this data. */
function stamp(model: string, data: Data, licenseId: number): Data {
  const rest = unstamp(data);
  // Data that uses relation objects (patient: { connect }) must name the license the same way
  const usesRelations = Object.keys(rest).some((k) => isRelationField(model, k));
  return usesRelations ? { ...rest, license: { connect: { id: licenseId } } } : { ...rest, licenseId };
}

/** Update data with any attempt to move the row to another clinic removed. */
function unstamp(data: Data): Data {
  const rest = { ...data };
  delete rest.licenseId;
  delete rest.license;
  return rest;
}

const READS = new Set(["findUnique", "findUniqueOrThrow", "findFirst", "findFirstOrThrow", "findMany", "count", "aggregate", "groupBy"]);
const asList = (v: unknown): Data[] => (v === undefined ? [] : Array.isArray(v) ? (v as Data[]) : [v as Data]);

/**
 * A query on a shared-with-own list (medicines, advice), as seen by one clinic, or by nobody in
 * particular (licenseId null: shared rows only, no writes).
 */
export function scopeSharedQuery(model: string, operation: string, args: Data | undefined, licenseId: number | null): Data {
  const a: Data = { ...(args ?? {}) };
  if (READS.has(operation)) {
    const where = (a.where as Data) ?? {};
    const visible = licenseId ? { OR: [{ licenseId: null }, { licenseId }] } : { licenseId: null };
    a.where = { ...where, AND: [...asList(where.AND), visible] };
    return a;
  }
  // Writes are a clinic's own rows only; the shared rows are the super admin's (unguarded client)
  if (!licenseId) throw new NoClinicError();
  return scopeQuery(model, operation, a, licenseId);
}

/** The query's arguments limited to one clinic. */
export function scopeQuery(model: string, operation: string, args: Data | undefined, licenseId: number): Data {
  const a: Data = { ...(args ?? {}) };

  if (READS_AND_FILTERED_WRITES.has(operation)) {
    a.where = { ...((a.where as Data) ?? {}), licenseId };
  }
  switch (operation) {
    case "create":
      refuseNestedWrites(model, (a.data as Data) ?? {});
      a.data = stamp(model, (a.data as Data) ?? {}, licenseId);
      break;
    case "createMany":
    case "createManyAndReturn": {
      const rows = ([] as Data[]).concat((a.data as Data | Data[]) ?? []);
      rows.forEach((r) => refuseNestedWrites(model, r));
      // createMany takes only plain columns, never relation objects
      a.data = rows.map((r) => ({ ...unstamp(r), licenseId }));
      break;
    }
    case "upsert":
      refuseNestedWrites(model, (a.create as Data) ?? {});
      refuseNestedWrites(model, (a.update as Data) ?? {});
      a.create = stamp(model, (a.create as Data) ?? {}, licenseId);
      a.update = unstamp((a.update as Data) ?? {});
      break;
    case "update":
    case "updateMany":
    case "updateManyAndReturn":
      refuseNestedWrites(model, (a.data as Data) ?? {});
      a.data = unstamp((a.data as Data) ?? {});
      break;
  }
  return a;
}
