import { rawPrisma } from "./db";
import { CLINIC_MODELS } from "./tenant-scope";

/**
 * One clinic's data as a single JSON file: everything it owns, for a clinic that leaves, wants its
 * own copy, or needs restoring on its own (the nightly database backup holds every clinic together).
 *
 * Written as a stream, a page of rows at a time, so a large clinic needn't fit in memory.
 * Left out: password hashes, session data and shared-link tokens, which would let someone sign in
 * or open links, and are of no use as records.
 */

type Table = { key: string; model: string; omit?: Record<string, true> };

export const EXPORT_TABLES: Table[] = [
  { key: "settings", model: "settings" },
  { key: "users", model: "user", omit: { password: true, sessionsValidAfter: true, currentLogin: true, isSupport: true } },
  { key: "chambers", model: "chamber" },
  { key: "doctorChambers", model: "doctorChamber" },
  { key: "staffChambers", model: "staffChamber" },
  { key: "patients", model: "patient" },
  { key: "appointments", model: "appointment" },
  { key: "appointmentLogs", model: "appointmentLog" },
  { key: "prescriptions", model: "prescription" },
  { key: "prescriptionTemplates", model: "prescriptionTemplate" },
  { key: "prescriptionShares", model: "prescriptionShare", omit: { token: true } },
  { key: "patientLedgers", model: "patientLedger" },
  { key: "bills", model: "bill" },
  { key: "paymentTransactions", model: "paymentTransaction" },
  { key: "billAdjustments", model: "billAdjustment" },
  { key: "writeOffs", model: "writeOff" },
  { key: "ledgerAudits", model: "ledgerAudit" },
  { key: "inventoryCategories", model: "inventoryCategory" },
  { key: "inventoryStores", model: "inventoryStore" },
  { key: "inventorySuppliers", model: "inventorySupplier" },
  { key: "inventoryItems", model: "inventoryItem" },
  { key: "stockIssued", model: "stockIssued" },
  { key: "expenses", model: "expense" },
  { key: "labVendors", model: "labVendor" },
  { key: "labVendorPrices", model: "labVendorPrice" },
  { key: "labCases", model: "labCase" },
  { key: "labCaseEvents", model: "labCaseEvent" },
  { key: "labPayments", model: "labPayment" },
  { key: "labPaymentAllocations", model: "labPaymentAllocation" },
  { key: "investigationPrices", model: "investigationPrice" },
  { key: "auditLogs", model: "auditLog" },
  { key: "recordVersions", model: "recordVersion" },
  // The clinic's own additions to the shared lists
  { key: "medicines", model: "medicine" },
  { key: "suggestions", model: "suggestion" },
];

// Every clinic table must be in the export; a new one that isn't fails loudly here
const exported = new Set(EXPORT_TABLES.map((t) => t.model));
for (const model of CLINIC_MODELS) {
  const delegate = model[0].toLowerCase() + model.slice(1);
  if (!exported.has(delegate)) throw new Error(`clinic-export: table ${model} is missing from EXPORT_TABLES`);
}

const PAGE = 500;
type Delegate = { findMany(args: unknown): Promise<{ id: number }[]> };
const delegateOf = (model: string) => (rawPrisma as unknown as Record<string, Delegate>)[model];

/** The file name for a clinic's export, e.g. clinic-3-bright-smile-2026-12-02.json */
export function exportFileName(licenseId: number, clinicName: string): string {
  const slug = clinicName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "clinic";
  return `clinic-${licenseId}-${slug}-${new Date().toLocaleDateString("en-CA")}.json`;
}

/** The clinic's data as a stream of JSON text. Null when there is no such clinic. */
export async function clinicExportStream(licenseId: number): Promise<{ stream: ReadableStream<Uint8Array>; fileName: string } | null> {
  const license = await rawPrisma.license.findUnique({ where: { id: licenseId } });
  if (!license) return null;
  const encoder = new TextEncoder();

  async function* chunks(): AsyncGenerator<string> {
    const header = { format: "dental-clinic-export", version: 1, exportedAt: new Date().toISOString(), clinic: license };
    yield JSON.stringify(header).slice(0, -1) + ',"tables":{';
    for (const [i, table] of EXPORT_TABLES.entries()) {
      yield `${i ? "," : ""}${JSON.stringify(table.key)}:[`;
      let afterId = 0;
      let first = true;
      for (;;) {
        const rows = await delegateOf(table.model).findMany({
          where: { licenseId, id: { gt: afterId }, ...(table.model === "user" && { isSupport: false }) },
          orderBy: { id: "asc" },
          take: PAGE,
          ...(table.omit && { omit: table.omit }),
        });
        for (const row of rows) {
          yield (first ? "" : ",") + JSON.stringify(row);
          first = false;
        }
        if (rows.length < PAGE) break;
        afterId = rows[rows.length - 1].id;
      }
      yield "]";
    }
    yield "}}";
  }

  const source = chunks();
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const next = await source.next();
      if (next.done) controller.close();
      else controller.enqueue(encoder.encode(next.value));
    },
    async cancel() {
      await source.return(undefined);
    },
  });
  return { stream, fileName: exportFileName(licenseId, license.clinicName) };
}

/** The HTTP response that downloads a clinic's export. */
export function exportResponse(file: { stream: ReadableStream<Uint8Array>; fileName: string }): Response {
  return new Response(file.stream, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${file.fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}
