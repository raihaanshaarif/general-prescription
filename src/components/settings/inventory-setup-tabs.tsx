"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/dashboard/settings/inventory-categories", label: "Categories" },
  { href: "/dashboard/settings/inventory-stores", label: "Stores" },
  { href: "/dashboard/settings/inventory-suppliers", label: "Suppliers" },
];

/** Switches between the three inventory lists, which share one menu entry. */
export function InventorySetupTabs() {
  const path = usePathname();
  return (
    <nav aria-label="Inventory setup" className="mb-4 inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800">
      {TABS.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={path === t.href ? "page" : undefined}
          className={`rounded px-3 py-1.5 text-[13px] font-medium ${
            path === t.href
              ? "bg-white text-slate-900 shadow-soft dark:bg-slate-950 dark:text-white"
              : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          }`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
