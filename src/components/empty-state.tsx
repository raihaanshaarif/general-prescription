"use client";

import { Calendar, Users, FileText, Package, DollarSign, ClipboardList } from "lucide-react";
import Link from "next/link";

interface EmptyStateProps {
  icon?: "calendar" | "users" | "file" | "package" | "dollar" | "clipboard";
  title: string;
  description?: string;
  actionLabel?: string;
  actionHref?: string;
}

const icons = {
  calendar: Calendar,
  users: Users,
  file: FileText,
  package: Package,
  dollar: DollarSign,
  clipboard: ClipboardList,
};

export function EmptyState({
  icon = "file",
  title,
  description,
  actionLabel,
  actionHref,
}: EmptyStateProps) {
  const Icon = icons[icon];

  return (
    <div className="flex flex-col items-center justify-center py-16 px-6">
      <div className="w-16 h-16 bg-slate-100 dark:bg-slate-800 rounded-xl flex items-center justify-center mb-4">
        <Icon size={28} className="text-slate-300 dark:text-slate-600" />
      </div>
      <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">
        {title}
      </h3>
      {description && (
        <p className="text-xs text-slate-400 dark:text-slate-500 text-center max-w-xs mb-4">
          {description}
        </p>
      )}
      {actionLabel && actionHref && (
        <Link href={actionHref} className="btn-primary text-sm">
          {actionLabel}
        </Link>
      )}
    </div>
  );
}
