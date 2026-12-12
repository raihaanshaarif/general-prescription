/**
 * Super admin staff. The owner (the first super admin, or anyone with no role set) can do
 * everything, and is the only one who adds staff and chooses what each may do.
 * No database here: used by routes, the session, and the menu.
 */
export const PLATFORM_ROLES = {
  owner: { label: "Owner", note: "Everything, including staff and settings" },
  manager: { label: "Manager", note: "Clinics, packages, billing, reports, support, announcements and shared lists; not staff or settings" },
  finance: { label: "Finance", note: "Billing and reports; sees clinics" },
  support: { label: "Support", note: "Sees clinics, opens them for support, resets their logins, keeps notes" },
} as const;
export type PlatformRole = keyof typeof PLATFORM_ROLES;

/** Parts of the super admin side, and the roles that may use each. */
const AREAS = {
  dashboard: ["owner", "manager", "finance", "support"],
  clinics: ["owner", "manager", "finance", "support"],
  clinicsEdit: ["owner", "manager"],
  clinicUsers: ["owner", "manager", "support"],
  notes: ["owner", "manager", "finance", "support"],
  packages: ["owner", "manager"],
  billing: ["owner", "manager", "finance"],
  reports: ["owner", "manager", "finance"],
  support: ["owner", "manager", "support"],
  lists: ["owner", "manager"],
  medicines: ["owner", "manager"],
  announcements: ["owner", "manager", "support"],
  settings: ["owner"],
  staff: ["owner"],
} as const satisfies Record<string, readonly PlatformRole[]>;
export type PlatformArea = keyof typeof AREAS;

export const roleOf = (platformRole: string | null | undefined): PlatformRole =>
  platformRole && platformRole in PLATFORM_ROLES ? (platformRole as PlatformRole) : "owner";

export const canUse = (platformRole: string | null | undefined, area: PlatformArea) =>
  (AREAS[area] as readonly string[]).includes(roleOf(platformRole));

/** Which area a super admin page belongs to, for the menu. */
export const PAGE_AREA: Record<string, PlatformArea> = {
  "/superadmin/overview": "dashboard",
  "/superadmin": "clinics",
  "/superadmin/packages": "packages",
  "/superadmin/billing": "billing",
  "/superadmin/reports": "reports",
  "/superadmin/announcements": "announcements",
  "/superadmin/support-log": "support",
  "/superadmin/lists": "lists",
  "/superadmin/medicine-db": "medicines",
  "/superadmin/drug-interactions": "medicines",
  "/superadmin/staff": "staff",
  "/superadmin/settings": "settings",
};
