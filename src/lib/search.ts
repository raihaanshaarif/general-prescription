/**
 * What a user typed into a search box, with an ID pulled out when it is one.
 * "PIDN-12" is a patient ID, "APPN-7" or "PN-7" an appointment ID, a bare "12" may be either.
 */
export interface ParsedSearch {
  text: string;
  id: number | null;
  kind: "patient" | "appointment" | "any" | null;
}

export function parseSearch(raw: string | null | undefined): ParsedSearch {
  const text = (raw ?? "").trim();
  const match = text.match(/^(pidn|appn|pn)?[\s\-#:]*(\d{1,9})$/i);
  if (!match) return { text, id: null, kind: null };
  const prefix = match[1]?.toLowerCase();
  return {
    text,
    id: Number(match[2]),
    kind: prefix === "pidn" ? "patient" : prefix ? "appointment" : "any",
  };
}

/** Client-side check that a row's IDs satisfy the search */
export function matchesIds(search: ParsedSearch, ids: { patientId?: number; appointmentId?: number }): boolean {
  if (search.id === null) return false;
  const digits = String(search.id);
  const hit = (id?: number) => id !== undefined && String(id).includes(digits);
  if (search.kind === "patient") return ids.patientId === search.id;
  if (search.kind === "appointment") return ids.appointmentId === search.id;
  return hit(ids.patientId) || hit(ids.appointmentId);
}
