/** Why the patient is coming, chosen when the appointment is booked. */
export type VisitType = "new" | "follow_up" | "report";

export const VISIT_TYPES: { value: VisitType; label: string; hint: string }[] = [
  { value: "new", label: "New", hint: "First visit, or a new problem" },
  { value: "follow_up", label: "Follow-up", hint: "Continuing earlier treatment" },
  { value: "report", label: "Report", hint: "Only showing a test report" },
];

export function isVisitType(value: unknown): value is VisitType {
  return value === "new" || value === "follow_up" || value === "report";
}

export function visitTypeLabel(value: string | null | undefined): string {
  return VISIT_TYPES.find((t) => t.value === value)?.label ?? "New";
}

/** Badge colours: new stands out, follow-up is calm, report is neutral. */
export function visitTypeBadge(value: string | null | undefined): string {
  if (value === "follow_up") return "badge badge-info";
  if (value === "report") return "badge badge-neutral";
  return "badge badge-success";
}
