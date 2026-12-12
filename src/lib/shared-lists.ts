/**
 * Who keeps which list. Used by the list API (the authority) and by the screens (to hide what a
 * user can't change). No database access here, so client components can import it.
 *
 * shared            One list for every clinic. Only the super admin changes it.
 * sharedWithClinic  The shared list plus private rows a clinic adds for itself (medicines).
 * sharedWithDoctor  Shared defaults plus the clinic's own rows (added by an admin) and each
 *                   doctor's own rows, seen only by that doctor and their staff (advice).
 * clinic            The clinic's own list (inventory setup).
 */
export type ListKind = "shared" | "sharedWithClinic" | "sharedWithDoctor" | "clinic";

export const LIST_KINDS: Record<string, ListKind> = {
  "chief-complaints": "shared",
  "medical-history": "shared",
  "systemic-alerts": "shared",
  "on-examination": "shared",
  investigations: "shared",
  diagnosis: "shared",
  "medicine-dosages": "shared",
  "medicine-meals": "shared",
  "medicine-durations": "shared",
  medicines: "sharedWithClinic",
  suggestions: "sharedWithDoctor",
  "inventory-categories": "clinic",
  "inventory-stores": "clinic",
  "inventory-suppliers": "clinic",
};

/** Lists whose items can have a group, shown in the prescription editor, and can be imported from a CSV. */
export const GROUPED_LISTS = ["chief-complaints", "on-examination", "medical-history", "systemic-alerts", "diagnosis", "investigations"];

/** Whose an item is, as the person looking at it sees it. */
export type ItemScope = "shared" | "clinic" | "mine" | "doctor";

export const SCOPE_LABELS: Record<ItemScope, string> = {
  shared: "Shared",
  clinic: "Your clinic",
  mine: "Yours",
  doctor: "A doctor's",
};

/** Shared lists the super admin may empty at once (to clear demo data before importing). */
export const CLEARABLE_LISTS = [
  "chief-complaints", "on-examination", "medical-history", "systemic-alerts", "diagnosis", "investigations",
  "suggestions", "medicine-dosages", "medicine-meals", "medicine-durations",
];

/** Whether this kind of user may add to this list. */
export function canAddTo(entity: string, userType: string | undefined): boolean {
  const kind = LIST_KINDS[entity];
  if (!kind || !userType) return false;
  if (kind === "shared") return userType === "superadmin";
  if (kind === "clinic") return userType === "admin" || userType === "doctor";
  return userType === "superadmin" || userType === "admin" || userType === "doctor";
}

/** Investigations: a clinic sets its own price and whether it does a test itself. */
export const canSetInvestigationPrices = (userType: string | undefined) => userType === "admin" || userType === "doctor";
