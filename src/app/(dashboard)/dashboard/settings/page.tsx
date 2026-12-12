import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { Building2, ClipboardList, DatabaseBackup, FileClock, Info, Package, Printer, Store, Tags, Truck, Users } from "lucide-react";

type Entry = { title: string; href: string; hint: string; icon: React.ComponentType<{ size?: number; className?: string }>; adminOnly?: boolean };

const GROUPS: { title: string; entries: Entry[] }[] = [
  {
    title: "Clinic",
    entries: [
      { title: "Basic Info", href: "/dashboard/settings/basic-info", hint: "Clinic name, contact details and time zone", icon: Info },
      { title: "Chambers", href: "/dashboard/settings/chambers", hint: "Branches, their doctors and the fallback print header", icon: Building2 },
      { title: "Print Layout", href: "/dashboard/settings/print-layout", hint: "Each doctor's prescription header, footer and pad per chamber", icon: Printer },
    ],
  },
  {
    title: "Prescription data",
    entries: [
      {
        title: "Prescription Data",
        href: "/dashboard/settings/prescription-data",
        hint: "Complaints, alerts, history, investigations, diagnoses, treatments, medicines, doses, meal and duration options, advice, templates",
        icon: ClipboardList,
      },
    ],
  },
  {
    title: "Inventory",
    entries: [
      { title: "Categories", href: "/dashboard/settings/inventory-categories", hint: "Groups for stock items", icon: Tags },
      { title: "Stores", href: "/dashboard/settings/inventory-stores", hint: "Where stock is kept", icon: Store },
      { title: "Suppliers", href: "/dashboard/settings/inventory-suppliers", hint: "Who stock is bought from", icon: Truck },
    ],
  },
  {
    title: "Team and security",
    entries: [
      { title: "Team", href: "/dashboard/hrm", hint: "Doctors, admins, staff and supervisors in one list", icon: Users },
      { title: "Export Data", href: "/dashboard/settings/backup", hint: "Download your clinic's records", icon: DatabaseBackup, adminOnly: true },
      { title: "Audit Log", href: "/dashboard/settings/audit-log", hint: "Who opened which record, and every change", icon: FileClock, adminOnly: true },
    ],
  },
];

/** One place to find every setting, grouped the way a clinic thinks about them. */
export default async function SettingsHome() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const isAdmin = ["admin", "superadmin"].includes(String((session.user as any).userType));

  return (
    <div className="space-y-6">
      <div className="page-header">
        <h1 className="page-title">Settings</h1>
        <p className="page-subtitle">Everything the clinic can set up, in four groups</p>
      </div>
      {GROUPS.map((g) => {
        const entries = g.entries.filter((e) => !e.adminOnly || isAdmin);
        if (entries.length === 0) return null;
        return (
          <section key={g.title} className="space-y-2">
            <h2 className="section-title">{g.title}</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {entries.map((e) => (
                <Link
                  key={e.href}
                  href={e.href}
                  className="card flex items-start gap-3 transition-colors hover:border-primary-200 hover:bg-primary-50/40 dark:hover:border-slate-700"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-700 dark:bg-primary-500/10 dark:text-primary-300">
                    <e.icon size={18} />
                  </span>
                  <span>
                    <span className="block font-medium text-slate-900 dark:text-slate-100">{e.title}</span>
                    <span className="mt-0.5 block text-[12.5px] text-slate-500 dark:text-slate-400">{e.hint}</span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        );
      })}
      <p className="flex items-center gap-1.5 text-xs text-slate-400">
        <Package size={13} aria-hidden /> Stock itself is managed under Inventory in the menu.
      </p>
    </div>
  );
}
