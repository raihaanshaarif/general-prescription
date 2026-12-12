/**
 * Investigations on a prescription (X-rays, vitality tests, blood tests…).
 *
 * Each investigation can name the teeth it applies to (e.g. an IOPA X-ray of
 * 36 and 37) or a jaw region (e.g. an occlusal X-ray of the upper jaw).
 * Which of those the editor asks for is set per investigation in
 * Settings → Investigations (`Investigation.toothMode`).
 */

export type InvestigationToothMode = "none" | "teeth" | "jaw";

export const INVESTIGATION_TOOTH_MODES: { value: InvestigationToothMode; label: string }[] = [
  { value: "none", label: "No teeth" },
  { value: "teeth", label: "Select teeth" },
  { value: "jaw", label: "Select jaw" },
];

export const JAW_REGIONS = ["Upper jaw", "Lower jaw", "Both jaws"] as const;

export interface InvestigationItem {
  name: string;
  /** FDI tooth numbers (permanent 11–48, primary 51–85). */
  teeth: number[];
  /** Jaw region for jaw-level investigations, e.g. "Upper jaw". */
  region?: string;
  /** Report / finding once the test is done, e.g. "Periapical radiolucency 36". */
  result?: string;
  /** Date (YYYY-MM-DD) of the visit where the test was ordered, when the result is recorded at a later visit. */
  orderedOn?: string;
  /** The test was done in the chamber at this visit, so it is on this visit's investigation bill. */
  doneHere?: boolean;
  /** What was charged for it when done in the chamber. */
  price?: number;
}

/** A test ordered at an earlier visit that has no result yet. */
export interface PendingInvestigation extends InvestigationItem {
  orderedOn: string;
  /** Already done (and billed) in the chamber; only the result is missing. */
  doneHere?: boolean;
}

export interface InvestigationOption {
  name: string;
  toothMode: InvestigationToothMode;
  /** The chamber can do this test itself (Settings → Investigations). */
  inChamber?: boolean;
  /** Charge for one; tooth X-rays are charged per tooth. */
  price?: number;
  /** Its group in Settings (X-rays, Blood tests ...), if it has one */
  group?: string;
}

/** Default charge for a test done in the chamber: the Settings price, per tooth when teeth are selected. */
export function investigationCharge(option: Pick<InvestigationOption, "price"> | undefined, item: Pick<InvestigationItem, "teeth">): number {
  const unit = Number(option?.price ?? 0);
  if (!Number.isFinite(unit) || unit <= 0) return 0;
  return Math.round(unit * Math.max(1, item.teeth.length) * 100) / 100;
}

/** Total of the tests done in the chamber at one visit. */
export function investigationBillTotal(items: InvestigationItem[]): number {
  const total = items.reduce((sum, item) => sum + (item.doneHere ? Number(item.price ?? 0) : 0), 0);
  return Math.round(total * 100) / 100;
}

export function isToothMode(value: unknown): value is InvestigationToothMode {
  return value === "none" || value === "teeth" || value === "jaw";
}

function isValidTooth(n: number): boolean {
  const quadrant = Math.floor(n / 10);
  const position = n % 10;
  if (quadrant >= 1 && quadrant <= 4) return position >= 1 && position <= 8;
  if (quadrant >= 5 && quadrant <= 8) return position >= 1 && position <= 5;
  return false;
}

/**
 * Accepts what is stored in the database or sent by the editor and returns a
 * clean list. Older prescriptions stored plain strings, so strings are
 * accepted as investigations without teeth.
 */
export function normalizeInvestigations(raw: unknown): InvestigationItem[] {
  if (!Array.isArray(raw)) return [];
  const items: InvestigationItem[] = [];
  for (const entry of raw) {
    if (typeof entry === "string") {
      const name = entry.trim();
      if (name) items.push({ name, teeth: [] });
      continue;
    }
    if (!entry || typeof entry !== "object") continue;
    const { name, teeth, region, result, orderedOn, doneHere, price } = entry as Record<string, unknown>;
    if (typeof name !== "string" || !name.trim()) continue;
    const cleanTeeth = Array.isArray(teeth)
      ? Array.from(
          new Set(
            teeth
              .map((t) => (typeof t === "string" ? parseInt(t, 10) : t))
              .filter((t): t is number => typeof t === "number" && Number.isInteger(t) && isValidTooth(t))
          )
        ).sort((a, b) => a - b)
      : [];
    const item: InvestigationItem = { name: name.trim().slice(0, 200), teeth: cleanTeeth };
    if (typeof region === "string" && region.trim()) item.region = region.trim().slice(0, 50);
    if (typeof result === "string" && result.trim()) item.result = result.trim().slice(0, 2000);
    if (typeof orderedOn === "string" && /^\d{4}-\d{2}-\d{2}$/.test(orderedOn)) item.orderedOn = orderedOn;
    if (doneHere === true) {
      item.doneHere = true;
      const amount = typeof price === "string" ? parseFloat(price) : price;
      item.price =
        typeof amount === "number" && Number.isFinite(amount) && amount > 0
          ? Math.min(Math.round(amount * 100) / 100, 9999999)
          : 0;
    }
    // The same test on the same teeth with the same result is only stored once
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

/**
 * Splits FDI tooth numbers into the four boxes of the printed tooth cross,
 * written the way dentists write a cross by hand: the box gives the quadrant,
 * so only the tooth's position is shown (36 → "6", primary 74 → "D").
 */
export function teethToCross(teeth: number[]): { ult: string; urt: string; llt: string; lrt: string } {
  const sorted = [...teeth].sort((a, b) => a - b);
  const label = (n: number) => (n >= 51 ? "ABCDE"[(n % 10) - 1] : String(n % 10));
  const pick = (quadrants: number[]) =>
    sorted.filter((n) => quadrants.includes(Math.floor(n / 10))).map(label).join("");
  // Same convention as teethSetToDiagnosisRecord (prescription-mappers.ts)
  return {
    urt: pick([1, 5]), // upper right
    ult: pick([2, 6]), // upper left
    llt: pick([3, 7]), // lower left
    lrt: pick([4, 8]), // lower right
  };
}

/** One-line label, e.g. "X-Ray (Periapical) · 36, 37" or "X-Ray (Occlusal) · Upper jaw". */
export function formatInvestigation(item: InvestigationItem): string {
  if (item.teeth.length > 0) return `${item.name} · ${item.teeth.join(", ")}`;
  if (item.region) return `${item.name} · ${item.region}`;
  return item.name;
}

/** Same test on the same teeth/jaw, used to match an order with its later result. */
export function investigationKey(item: InvestigationItem): string {
  return `${item.name.trim().toLowerCase()}|${[...item.teeth].sort((a, b) => a - b).join(",")}|${(item.region ?? "").toLowerCase()}`;
}

/**
 * Tests ordered at earlier visits that never got a result.
 * `visits` must be newest first; a result recorded at any later visit
 * (or the same visit) clears the order.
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
      if (item.result?.trim()) done.add(investigationKey(item));
      if (item.doneHere) billed.add(investigationKey(item));
    }
    for (const item of visit.investigations) {
      const key = investigationKey(item);
      if (item.result?.trim() || done.has(key) || seen.has(key)) continue;
      seen.add(key);
      // A test first ordered on an earlier date keeps that date
      const entry: PendingInvestigation = { name: item.name, teeth: item.teeth, region: item.region, orderedOn: item.orderedOn ?? visit.date };
      if (billed.has(key)) entry.doneHere = true;
      pending.push(entry);
    }
  }
  return pending;
}
