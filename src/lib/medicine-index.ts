/**
 * The medicine database as a compact list a browser downloads once and searches by itself, so
 * typing in the prescription editor asks the server nothing. Names only: the long clinical text
 * stays on the server and is fetched for one medicine at a time.
 * No database or browser code here: the server packs with pack(), the browser reads with unpack().
 */
export type IndexRow = { id: number; fullName: string; genericName: string; strength: string; dosageForm: string; manufacturer: string };

/** Repeated words (generics, forms, makers) are sent once and referred to by position. */
export type PackedIndex = { v: number; generics: string[]; forms: string[]; makers: string[]; rows: [number, string, string, number, number, number][] };

export function pack(v: number, rows: IndexRow[]): PackedIndex {
  const table = () => {
    const list: string[] = [];
    const at = new Map<string, number>();
    return { list, of: (s: string) => at.get(s) ?? (at.set(s, list.push(s) - 1), list.length - 1) };
  };
  const g = table();
  const f = table();
  const m = table();
  return { v, generics: g.list, forms: f.list, makers: m.list, rows: rows.map((r) => [r.id, r.fullName, r.strength, g.of(r.genericName), f.of(r.dosageForm), m.of(r.manufacturer)]) };
}

type Entry = IndexRow & { hay: string; name: string; generic: string };
export type MedicineIndex = { v: number; entries: Entry[] };

export function unpack(p: PackedIndex): MedicineIndex {
  return {
    v: p.v,
    entries: p.rows.map(([id, fullName, strength, gi, fi, mi]) => {
      const genericName = p.generics[gi];
      const manufacturer = p.makers[mi];
      return { id, fullName, strength, genericName, dosageForm: p.forms[fi], manufacturer, name: fullName.toLowerCase(), generic: genericName.toLowerCase(), hay: `${fullName} ${genericName} ${manufacturer}`.toLowerCase() };
    }),
  };
}

/** Every word typed must appear in the name, generic or maker; names starting with the first word come first. */
export function searchIndex(index: MedicineIndex, q: string, take = 12): IndexRow[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
  if (!words.length) return [];
  const first = words[0];
  const found: { e: Entry; rank: number }[] = [];
  for (const e of index.entries) {
    if (words.every((w) => e.hay.includes(w))) found.push({ e, rank: e.name.startsWith(first) ? 0 : e.generic.startsWith(first) ? 1 : 2 });
  }
  // Within a match, tablets and capsules first: they are what a GP writes most
  const oral = (e: Entry) => (/tablet|capsule/i.test(e.dosageForm) ? 0 : 1);
  found.sort((a, b) => a.rank - b.rank || oral(a.e) - oral(b.e) || (a.e.fullName < b.e.fullName ? -1 : a.e.fullName > b.e.fullName ? 1 : 0));
  return found.slice(0, take).map((x) => x.e);
}

const plain = (s: string) => s.toLowerCase().replace(/\s+/g, "");

/** The brands that can stand in for one: same generic and strength, the same dosage form first. */
export function sameGenericInIndex(index: MedicineIndex, of: { genericName: string; strength: string; dosageForm: string }, take = 300): IndexRow[] {
  const generic = of.genericName.trim().toLowerCase();
  const strength = plain(of.strength);
  const form = of.dosageForm.trim().toLowerCase();
  return index.entries
    .filter((e) => e.generic === generic && (!strength || plain(e.strength) === strength))
    .sort((a, b) => Number(b.dosageForm.toLowerCase() === form) - Number(a.dosageForm.toLowerCase() === form) || (a.fullName < b.fullName ? -1 : a.fullName > b.fullName ? 1 : 0))
    .slice(0, take);
}
