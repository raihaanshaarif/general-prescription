/**
 * Keeps the first of each group of items that share a key.
 * Used so a prescription or a Settings list never stores the same entry twice.
 */
export function uniqueBy<T>(items: T[], key: (item: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const k = key(item);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Case and spacing do not make a different entry: "Chest  Pain" equals "chest pain". */
export function sameText(value: unknown): string {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ").toLowerCase() : "";
}

/** Trimmed strings, empty ones dropped, each listed once. */
export function uniqueStrings(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const strings = raw
    .filter((v): v is string => typeof v === "string")
    .map((v) => v.trim().replace(/\s+/g, " "))
    .filter(Boolean);
  return uniqueBy(strings, sameText);
}

/** Exact copies only; the same medicine with a different dose or duration is kept. */
export function uniqueJson<T>(raw: unknown): T[] {
  if (!Array.isArray(raw)) return [];
  return uniqueBy(raw as T[], (item) => JSON.stringify(item));
}
