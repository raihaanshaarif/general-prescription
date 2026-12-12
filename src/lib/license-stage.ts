/**
 * Where a clinic stands with its subscription, from its license row and the platform's grace days.
 * No database here: the database client, sign-in, middleware helpers and screens all use it.
 *
 *   active     working normally
 *   expiring   working normally, ends within 7 days (a reminder shows)
 *   grace      the subscription ended; still working normally for the grace days
 *   expired    grace is over: locked, nobody can sign in until it is renewed (nothing is deleted)
 *   suspended  stopped by the super admin: cannot sign in
 */
export type LicenseStage = "active" | "expiring" | "grace" | "expired" | "suspended";

export const EXPIRING_DAYS = 7;
const DAY = 86400_000;

export type StageInput = { isActive: boolean; expiryDate: Date | string | null };

export function licenseStage(l: StageInput, graceDays: number, now = Date.now()) {
  if (!l.isActive) return { stage: "suspended" as LicenseStage, daysLeft: null, graceEnds: null };
  if (!l.expiryDate) return { stage: "active" as LicenseStage, daysLeft: null, graceEnds: null };
  const end = new Date(l.expiryDate).getTime();
  const graceEnds = new Date(end + graceDays * DAY);
  if (now <= end) {
    const daysLeft = Math.ceil((end - now) / DAY);
    return { stage: (daysLeft <= EXPIRING_DAYS ? "expiring" : "active") as LicenseStage, daysLeft, graceEnds };
  }
  if (now <= graceEnds.getTime()) return { stage: "grace" as LicenseStage, daysLeft: 0, graceEnds };
  return { stage: "expired" as LicenseStage, daysLeft: 0, graceEnds };
}

export const STAGE_LABEL: Record<LicenseStage, { label: string; badge: string }> = {
  active: { label: "Active", badge: "badge badge-completed" },
  expiring: { label: "Expiring soon", badge: "badge badge-warning" },
  grace: { label: "Grace period", badge: "badge badge-warning" },
  expired: { label: "Expired (locked)", badge: "badge badge-danger" },
  suspended: { label: "Suspended", badge: "badge badge-neutral" },
};

/**
 * Parts of the app a package can include. Each lists the pages and APIs it covers; a clinic
 * whose package leaves a feature out doesn't see it in the menu and is refused by the server.
 */
export const FEATURES = [
  { key: "lab", label: "Lab work", paths: ["/dashboard/lab-work", "/api/lab-cases", "/api/lab-vendors", "/api/lab-payments"] },
  { key: "inventory", label: "Inventory", paths: ["/dashboard/inventory", "/api/inventory"] },
  { key: "finance", label: "Finance (income and expenses)", paths: ["/dashboard/finance", "/api/expenses"] },
  { key: "reports", label: "Reports", paths: ["/dashboard/reports"] },
  { key: "export", label: "Data export", paths: ["/dashboard/settings/backup", "/api/export"] },
] as const;
export type FeatureKey = (typeof FEATURES)[number]["key"];
export const FEATURE_KEYS = FEATURES.map((f) => f.key) as FeatureKey[];

/** The feature a path belongs to, if any. */
export function featureOfPath(path: string): FeatureKey | null {
  for (const f of FEATURES) if (f.paths.some((p) => path === p || path.startsWith(p + "/"))) return f.key;
  return null;
}

export const hasFeature = (terms: { allFeatures: boolean; features: string[] }, key: string) =>
  terms.allFeatures || terms.features.includes(key);
