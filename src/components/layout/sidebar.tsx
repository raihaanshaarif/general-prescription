"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { featureOfPath } from "@/lib/license-stage";
import { canUse, PAGE_AREA } from "@/lib/platform-roles";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  Calendar,
  DollarSign,
  UserCog,
  Package,
  CreditCard,
  FileBarChart,
  Settings,
  ChevronDown,
  ShieldCheck,
  ListChecks, Package as PackageIcon, ScrollText, Wallet, Settings2, BarChart3, Megaphone, Pill, ShieldAlert } from "lucide-react";

interface SidebarProps {
  userType: string;
  /** Features of the clinic's package; null or absent means all */
  features?: string[] | null;
  /** A super admin's staff role (empty: owner) */
  platformRole?: string | null;
  collapsed: boolean;
  onMenuItemClick?: () => void;
}

interface MenuChild {
  title: string;
  href: string;
  roles?: string[];
  /** Other pages that belong to this link, so it stays highlighted there. */
  also?: string[];
}

interface MenuItem {
  title: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
  href?: string;
  roles?: string[];
  children?: MenuChild[];
}

interface MenuSection {
  label: string;
  items: MenuItem[];
}

const SECTIONS: MenuSection[] = [
  {
    label: "Overview",
    items: [
      { title: "Dashboard", icon: LayoutDashboard, href: "/superadmin/overview", roles: ["superadmin"] },
      { title: "Clinics", icon: ShieldCheck, href: "/superadmin", roles: ["superadmin"] },
      { title: "Packages", icon: PackageIcon, href: "/superadmin/packages", roles: ["superadmin"] },
      { title: "Billing", icon: Wallet, href: "/superadmin/billing", roles: ["superadmin"] },
      { title: "Reports", icon: BarChart3, href: "/superadmin/reports", roles: ["superadmin"] },
      { title: "Announcements", icon: Megaphone, href: "/superadmin/announcements", roles: ["superadmin"] },
      { title: "Support Log", icon: ScrollText, href: "/superadmin/support-log", roles: ["superadmin"] },
      { title: "Staff", icon: UserCog, href: "/superadmin/staff", roles: ["superadmin"] },
      { title: "Settings", icon: Settings2, href: "/superadmin/settings", roles: ["superadmin"] },
      { title: "Shared Lists", icon: ListChecks, href: "/superadmin/lists", roles: ["superadmin"] },
      { title: "Medicine Database", icon: Pill, href: "/superadmin/medicine-db", roles: ["superadmin"] },
      { title: "Drug Interactions", icon: ShieldAlert, href: "/superadmin/drug-interactions", roles: ["superadmin"] },
      { title: "Dashboard", icon: LayoutDashboard, href: "/dashboard" },
    ],
  },
  {
    label: "Clinical",
    items: [
      {
        title: "Patients",
        icon: Users,
        children: [
          { title: "Add Patient", href: "/dashboard/patients/add" },
          { title: "Patient List", href: "/dashboard/patients" },
        ],
      },
      {
        title: "Appointment",
        icon: Calendar,
        children: [
          { title: "Add Appointment", href: "/dashboard/appointments/add" },
          { title: "Today's Appointment", href: "/dashboard/appointments/today" },
          { title: "All Appointments", href: "/dashboard/appointments" },
          { title: "Calendar", href: "/dashboard/appointments/calendar" },
          { title: "Next Visit List", href: "/dashboard/appointments/next-visit" },
        ],
      },
      { title: "Medicine Guide", icon: Pill, href: "/dashboard/medicines", roles: ["admin", "doctor"] },
    ],
  },
  {
    label: "Revenue",
    items: [
      {
        title: "Billing",
        icon: DollarSign,
        roles: ["admin", "doctor"],
        children: [
          { title: "Consultation", href: "/dashboard/billing/consultation" },
          { title: "Investigation", href: "/dashboard/billing/investigation" },
          { title: "Due Collection", href: "/dashboard/billing/due-collection" },
          { title: "Adjustments", href: "/dashboard/billing/adjustments" },
        ],
      },
      {
        title: "Finance",
        icon: CreditCard,
        roles: ["admin", "doctor"],
        children: [
          { title: "Income", href: "/dashboard/finance/income" },
          { title: "Expense", href: "/dashboard/finance/expense" },
        ],
      },
      {
        title: "Reports",
        icon: FileBarChart,
        roles: ["admin", "doctor"],
        children: [
          { title: "Patient Ledgers", href: "/dashboard/reports/patient-ledgers" },
          { title: "Patient Due Report", href: "/dashboard/reports/patient-due" },
          { title: "Inventory Report", href: "/dashboard/reports/inventory" },
        ],
      },
    ],
  },
  {
    label: "Operations",
    items: [
      {
        title: "Team",
        icon: UserCog,
        roles: ["admin", "doctor"],
        children: [
          { title: "Add Member", href: "/dashboard/hrm/add" },
          { title: "Team List", href: "/dashboard/hrm", also: ["/dashboard/settings/users"] },
        ],
      },
      {
        title: "Inventory",
        icon: Package,
        roles: ["admin", "doctor"],
        children: [
          { title: "Add Stock", href: "/dashboard/inventory/add" },
          { title: "Stock List", href: "/dashboard/inventory/stock" },
          { title: "Stock Issued", href: "/dashboard/inventory/issued" },
        ],
      },
      {
        title: "Settings",
        icon: Settings,
        roles: ["admin", "doctor"],
        children: [
          { title: "All Settings", href: "/dashboard/settings" },
          { title: "Basic Info", href: "/dashboard/settings/basic-info" },
          { title: "Chambers", href: "/dashboard/settings/chambers" },
          { title: "Print Layout", href: "/dashboard/settings/print-layout" },
          { title: "Prescription Data", href: "/dashboard/settings/prescription-data" },
          {
            title: "Inventory Setup",
            href: "/dashboard/settings/inventory-categories",
            also: ["/dashboard/settings/inventory-stores", "/dashboard/settings/inventory-suppliers"],
          },
          { title: "Export Data", href: "/dashboard/settings/backup", roles: ["admin"] },
          { title: "Audit Log", href: "/dashboard/settings/audit-log", roles: ["admin"] },
        ],
      },
    ],
  },
];

// The super admin has no clinic, so only the items made for them; everyone else every item
// not limited to other roles.
/** Whether a menu link's feature is in the clinic's package. */
const inPackage = (href: string | undefined, features: string[] | null) => {
  if (!href || !features) return true;
  const f = featureOfPath(href);
  return !f || features.includes(f);
};

const allowed = (roles: string[] | undefined, userType: string) =>
  userType === "superadmin" ? !!roles?.includes("superadmin") : !roles || roles.includes(userType);

export function Sidebar({ userType, features = null, platformRole = null, collapsed, onMenuItemClick }: SidebarProps) {
  const pathname = usePathname();

  const sections = useMemo(
    () =>
      SECTIONS.map((section) => ({
        ...section,
        items: section.items
          .filter((item) => allowed(item.roles, userType) && inPackage(item.href, features) && (userType !== "superadmin" || !item.href || !PAGE_AREA[item.href] || canUse(platformRole, PAGE_AREA[item.href])))
          .map((item) => ({
            ...item,
            children: item.children?.filter((c) => allowed(c.roles, userType) && inPackage(c.href, features)),
          }))
          .filter((item) => item.href || (item.children?.length ?? 0) > 0),
      })).filter((section) => section.items.length > 0),
    [userType, features, platformRole]
  );

  // The most specific link that matches the current URL is the active one, so
  // detail pages (e.g. /dashboard/patients/12) keep "Patient List" highlighted.
  const activeHref = useMemo(() => {
    let best: string | null = null;
    let bestLen = 0;
    for (const section of sections) {
      for (const item of section.items) {
        const links = item.children ? item.children.map((c) => ({ href: c.href, paths: [c.href, ...(c.also ?? [])] })) : item.href ? [{ href: item.href, paths: [item.href] }] : [];
        for (const { href, paths } of links) {
          for (const path of paths) {
            const exactOnly = path === "/dashboard" || path === "/superadmin" || path === "/dashboard/settings";
            const matches = pathname === path || (!exactOnly && pathname.startsWith(path + "/"));
            if (matches && path.length > bestLen) {
              best = href;
              bestLen = path.length;
            }
          }
        }
      }
    }
    return best;
  }, [pathname, sections]);

  const activeGroup = sections
    .flatMap((s) => s.items)
    .find((item) => item.children?.some((c) => c.href === activeHref))?.title;

  const [openMenus, setOpenMenus] = useState<string[]>(() =>
    Array.from(new Set(["Patients", "Appointment", ...(activeGroup ? [activeGroup] : [])]))
  );

  const toggleMenu = (title: string) => {
    setOpenMenus((prev) =>
      prev.includes(title) ? prev.filter((m) => m !== title) : [...prev, title]
    );
  };

  const itemBase =
    "group/item relative flex w-full items-center gap-3 rounded-xl px-3.5 h-10 text-[14px] font-medium transition-colors duration-150";
  const itemIdle = "text-[#B9D3D2] hover:bg-white/[0.07] hover:text-white";
  const itemActive = "bg-gradient-to-r from-[#2DD4BF]/[0.22] to-[#2DD4BF]/[0.06] text-white shadow-[inset_3px_0_0_#2DD4BF]";

  return (
    <aside
      aria-label="Main navigation"
      className={`sidebar-scroll fixed left-0 top-0 z-40 flex h-full flex-col border-r border-sidebar-border bg-sidebar bg-[linear-gradient(180deg,#06262B_0%,#0A3A40_60%,#0C4A4C_100%)] text-slate-300 transition-[width] duration-200 ease-out ${
        collapsed ? "w-[72px] overflow-visible" : "w-[256px] overflow-x-hidden"
      }`}
    >
      {/* Brand */}
      <div className="flex h-[56px] flex-shrink-0 items-center gap-3 border-b border-sidebar-border px-4">
        <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-[11px] bg-gradient-to-br from-[#2DD4BF] to-[#0F766E] text-white shadow-[0_8px_18px_-6px_rgb(45_212_191/0.6)]">
          <RxMark />
        </div>
        {!collapsed && (
          <div className="min-w-0 leading-tight">
            <p className="truncate font-display text-[16px] font-bold tracking-tight text-white">e-Prescription</p>
            <p className="truncate text-[11.5px] text-[#8FB5B4]">Medical Clinic</p>
          </div>
        )}
      </div>

      {/* Navigation */}
      {/* Collapsed: no scroll box, so the hover labels and flyouts can show beside the rail. */}
      <nav className={`flex-1 px-3 py-4 ${collapsed ? "overflow-visible" : "overflow-y-auto overflow-x-hidden"}`}>
        {sections.map((section, sIdx) => (
          <div key={section.label} className={sIdx > 0 ? "mt-5" : ""}>
            {collapsed ? (
              sIdx > 0 && <div className="mx-2 mb-3 border-t border-sidebar-border" aria-hidden />
            ) : (
              <p className="mb-1.5 px-3.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#7FA9A8]">
                {section.label}
              </p>
            )}
            <ul className="space-y-0.5">
              {section.items.map((item) => {
                const Icon = item.icon;
                const isGroupActive = item.children
                  ? item.children.some((c) => c.href === activeHref)
                  : item.href === activeHref;
                const isOpen = openMenus.includes(item.title);
                const submenuId = `nav-${item.title.toLowerCase().replace(/\W+/g, "-")}`;

                if (!item.children) {
                  return (
                    <li key={item.title}>
                      <Link
                        href={item.href!}
                        onClick={onMenuItemClick}
                        aria-current={isGroupActive ? "page" : undefined}
                        aria-label={collapsed ? item.title : undefined}
                        className={`${itemBase} ${isGroupActive ? itemActive : itemIdle} ${collapsed ? "justify-center px-0" : ""}`}
                      >
                        {isGroupActive && <ActiveBar />}
                        <Icon size={18} strokeWidth={1.75} className="flex-shrink-0" />
                        {collapsed ? <RailTip>{item.title}</RailTip> : <span className="truncate">{item.title}</span>}
                      </Link>
                    </li>
                  );
                }

                return (
                  <li key={item.title} className="group relative">
                    <button
                      type="button"
                      onClick={() => !collapsed && toggleMenu(item.title)}
                      aria-expanded={collapsed ? undefined : isOpen}
                      aria-controls={collapsed ? undefined : submenuId}
                      aria-haspopup={collapsed ? "menu" : undefined}
                      aria-label={collapsed ? item.title : undefined}
                      className={`${itemBase} ${
                        isGroupActive ? "text-white" : itemIdle
                      } ${collapsed ? "justify-center px-0" : ""} ${
                        isGroupActive && collapsed ? itemActive : ""
                      }`}
                    >
                      {isGroupActive && collapsed && <ActiveBar />}
                      <Icon
                        size={18}
                        strokeWidth={1.75}
                        className={`flex-shrink-0 ${isGroupActive ? "text-primary-300" : ""}`}
                      />
                      {!collapsed && (
                        <>
                          <span className="flex-1 truncate text-left">{item.title}</span>
                          <ChevronDown
                            size={14}
                            aria-hidden
                            className={`text-sidebar-muted transition-transform duration-150 ${isOpen ? "" : "-rotate-90"}`}
                          />
                        </>
                      )}
                    </button>

                    {/* Expanded sidebar: inline submenu */}
                    {!collapsed && isOpen && (
                      <ul id={submenuId} className="relative mb-1 mt-0.5 space-y-0.5 pl-[30px]">
                        <span aria-hidden className="absolute bottom-1 left-[20px] top-1 w-px bg-sidebar-border" />
                        {item.children.map((child) => {
                          const active = child.href === activeHref;
                          return (
                            <li key={child.href}>
                              <Link
                                href={child.href}
                                onClick={onMenuItemClick}
                                aria-current={active ? "page" : undefined}
                                className={`relative flex h-9 items-center rounded-[10px] px-3 text-[13.5px] transition-colors duration-150 ${
                                  active
                                    ? "bg-[#2DD4BF]/[0.14] font-medium text-white"
                                    : "text-[#9FC2C1] hover:bg-white/[0.07] hover:text-white"
                                }`}
                              >
                                {active && (
                                  <span aria-hidden className="absolute -left-[10.5px] top-1/2 h-4 w-[2px] -translate-y-1/2 rounded-full bg-[#2DD4BF]" />
                                )}
                                <span className="truncate">{child.title}</span>
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    )}

                    {/* Collapsed sidebar: flyout on hover / keyboard focus */}
                    {collapsed && (
                      <div className="invisible absolute left-full top-0 z-50 pl-2 opacity-0 transition-opacity duration-100 group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
                        <div role="menu" className="min-w-[200px] rounded-lg border border-slate-200 bg-white py-1.5 shadow-popover dark:border-slate-700 dark:bg-slate-900">
                          <p className="px-3 pb-1.5 pt-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">
                            {item.title}
                          </p>
                          {item.children.map((child) => {
                            const active = child.href === activeHref;
                            return (
                              <Link
                                key={child.href}
                                href={child.href}
                                role="menuitem"
                                onClick={onMenuItemClick}
                                aria-current={active ? "page" : undefined}
                                className={`mx-1.5 flex h-8 items-center rounded-md px-2.5 text-[13px] transition-colors duration-100 ${
                                  active
                                    ? "bg-primary-50 font-medium text-primary-700 dark:bg-primary-500/10 dark:text-primary-300"
                                    : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                                }`}
                              >
                                {child.title}
                              </Link>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {!collapsed && (
        <div className="flex-shrink-0 border-t border-sidebar-border px-4 py-3">
          <dl className="space-y-1 text-[11px] text-sidebar-muted">
            {[
              ["New patient", "N"],
              ["New appointment", "A"],
              ["Find patient", "K"],
            ].map(([label, key]) => (
              <div key={key} className="flex items-center justify-between">
                <dt>{label}</dt>
                <dd>
                  <kbd className="rounded border border-sidebar-border px-1 font-sans text-[10px] text-slate-300">⌘{key}</kbd>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </aside>
  );
}

/** Label beside an icon in the collapsed rail, on hover and keyboard focus. */
function RailTip({ children }: { children: ReactNode }) {
  return (
    <span
      aria-hidden
      className="pointer-events-none invisible absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 whitespace-nowrap rounded-md bg-slate-900 px-2.5 py-1 text-[12.5px] font-medium text-white opacity-0 shadow-popover transition-opacity duration-100 group-hover/item:visible group-hover/item:opacity-100 group-focus-visible/item:visible group-focus-visible/item:opacity-100 dark:bg-slate-700"
    >
      {children}
    </span>
  );
}

function ActiveBar() {
  return (
    <span
      aria-hidden
      className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-[#2DD4BF] shadow-[0_0_8px_rgb(45_212_191/0.8)]"
    />
  );
}

/** Simple ℞ glyph for the brand mark. */
function RxMark() {
  return (
    <span aria-hidden className="font-display text-[15px] font-bold leading-none">
      ℞
    </span>
  );
}
