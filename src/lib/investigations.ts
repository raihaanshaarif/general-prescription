/**
 * Investigations on a prescription (blood tests, X-rays, ECG…), with the
 * result once the report is back and the charge when done in the chamber.
 */

export interface InvestigationItem {
  name: string;
  /** Report / finding once the test is done, e.g. "Hb 10.2 g/dL". */
  result?: string;
  /** Date (YYYY-MM-DD) of the visit where the test was ordered, when the result is recorded at a later visit. */
  orderedOn?: string;
  /** The test was done in the chamber at this visit, so it is on this visit's investigation bill. */
  doneHere?: boolean;
  /** What was charged for it when done in the chamber. */
  price?: number;
  /** The doctor dismissed this earlier order at this visit: it stops showing as pending and is not printed. */
  dismissed?: boolean;
}

/** A test ordered at an earlier visit that has no result yet. */
export interface PendingInvestigation extends InvestigationItem {
  orderedOn: string;
  /** Already done (and billed) in the chamber; only the result is missing. */
  doneHere?: boolean;
}

export interface InvestigationOption {
  name: string;
  /** The chamber can do this test itself (Settings → Investigations). */
  inChamber?: boolean;
  /** Charge for one test. */
  price?: number;
  /** Its group in Settings (X-rays, Blood tests ...), if it has one */
  group?: string;
}

/** Default charge for a test done in the chamber: the Settings price. */
export function investigationCharge(option: Pick<InvestigationOption, "price"> | undefined): number {
  const unit = Number(option?.price ?? 0);
  if (!Number.isFinite(unit) || unit <= 0) return 0;
  return Math.round(unit * 100) / 100;
}

/** Total of the tests done in the chamber at one visit. */
export function investigationBillTotal(items: InvestigationItem[]): number {
  const total = items.reduce((sum, item) => sum + (item.doneHere ? Number(item.price ?? 0) : 0), 0);
  return Math.round(total * 100) / 100;
}

/**
 * Accepts what is stored in the database or sent by the editor and returns a
 * clean list. Older prescriptions stored plain strings, so strings are
 * accepted too.
 */
export function normalizeInvestigations(raw: unknown): InvestigationItem[] {
  if (!Array.isArray(raw)) return [];
  const items: InvestigationItem[] = [];
  for (const entry of raw) {
    if (typeof entry === "string") {
      const name = entry.trim();
      if (name) items.push({ name });
      continue;
    }
    if (!entry || typeof entry !== "object") continue;
    const { name, result, orderedOn, doneHere, price, dismissed } = entry as Record<string, unknown>;
    if (typeof name !== "string" || !name.trim()) continue;
    const item: InvestigationItem = { name: name.trim().slice(0, 200) };
    if (typeof result === "string" && result.trim()) item.result = result.trim().slice(0, 2000);
    if (typeof orderedOn === "string" && /^\d{4}-\d{2}-\d{2}$/.test(orderedOn)) item.orderedOn = orderedOn;
    if (dismissed === true && !item.result) item.dismissed = true;
    if (doneHere === true) {
      item.doneHere = true;
      const amount = typeof price === "string" ? parseFloat(price) : price;
      item.price =
        typeof amount === "number" && Number.isFinite(amount) && amount > 0
          ? Math.min(Math.round(amount * 100) / 100, 9999999)
          : 0;
    }
    // The same test with the same result is only stored once
    const twin = items.find((x) => investigationKey(x) === investigationKey(item) && (x.result ?? "") === (item.result ?? ""));
    if (twin) {
      // Keep the charge if only one of the two copies was marked as done here
      if (item.doneHere && !twin.doneHere) {
        twin.doneHere = true;
        twin.price = item.price;
      }
      continue;
    }
    items.push(item);
  }
  return items;
}

/** One-line label. */
export function formatInvestigation(item: InvestigationItem): string {
  return item.name;
}

/** Same test, used to match an order with its later result. */
export function investigationKey(item: InvestigationItem): string {
  return item.name.trim().toLowerCase();
}

/**
 * Tests ordered at earlier visits that never got a result.
 * `visits` must be newest first; a result recorded at any later visit
 * (or the same visit) clears the order, and so does dismissing it.
 */
export function pendingInvestigations(
  visits: { date: string; investigations: InvestigationItem[] }[]
): PendingInvestigation[] {
  const done = new Set<string>();
  const billed = new Set<string>();
  const seen = new Set<string>();
  const pending: PendingInvestigation[] = [];
  for (const visit of visits) {
    for (const item of visit.investigations) {
      if (item.result?.trim() || item.dismissed) done.add(investigationKey(item));
      if (item.doneHere) billed.add(investigationKey(item));
    }
    for (const item of visit.investigations) {
      const key = investigationKey(item);
      if (item.result?.trim() || done.has(key) || seen.has(key)) continue;
      seen.add(key);
      // A test first ordered on an earlier date keeps that date
      const entry: PendingInvestigation = { name: item.name, orderedOn: item.orderedOn ?? visit.date };
      if (billed.has(key)) entry.doneHere = true;
      pending.push(entry);
    }
  }
  return pending;
}
