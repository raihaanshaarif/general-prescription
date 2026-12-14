"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { signOut } from "next-auth/react";
import { useShortcutKeys } from "@/components/keyboard-shortcuts";
import { usePathname } from "next/navigation";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  Menu,
  Search,
  RefreshCw,
  Printer,
  LogOut,
  Settings,
  ChevronDown,
  ChevronRight,
  Building2,
  KeyRound,
  Maximize,
  Minimize,
  ArrowLeftRight, ShieldCheck } from "lucide-react";

interface NavbarProps {
  user: {
    firstName: string;
    lastName: string;
    email: string;
    picture: string;
    userType: string;
    subscriptionPlan: string;
    activeChamberName?: string;
    activeChamberId?: number | null;
  };
  companyName: string;
  companyTagline?: string;
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
}

const iconButton =
  "inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors duration-150 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white";

export function Navbar({
  user,
  sidebarCollapsed,
  onToggleSidebar,
}: NavbarProps) {
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const pathname = usePathname();
  const keys = useShortcutKeys();
  const menuRef = useRef<HTMLDivElement>(null);

  // Restore fullscreen state from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem("fullscreen");
    if (saved === "true" && !document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    }

    const handleChange = () => {
      const fs = !!document.fullscreenElement;
      setIsFullscreen(fs);
      localStorage.setItem("fullscreen", String(fs));
    };
    document.addEventListener("fullscreenchange", handleChange);
    return () => document.removeEventListener("fullscreenchange", handleChange);
  }, []);

  // Close the account menu on Escape.
  useEffect(() => {
    if (!showUserMenu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowUserMenu(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [showUserMenu]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  // Generate breadcrumb from pathname
  const segments = pathname.split("/").filter(Boolean).slice(1); // remove 'dashboard'
  const breadcrumbs = segments.map((seg, i) => ({
    label: /^\d+$/.test(seg)
      ? `#${seg}`
      : seg === "hrm"
        ? "Team"
        : seg.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
    href: "/dashboard/" + segments.slice(0, i + 1).join("/"),
    isLast: i === segments.length - 1,
  }));

  const initials = `${user.firstName[0] ?? ""}${user.lastName[0] ?? ""}`.toUpperCase();

  return (
    <header
      className={`fixed left-0 right-0 top-0 z-30 flex h-[56px] items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur-md transition-[left] duration-200 ease-out dark:border-slate-800 dark:bg-slate-900/90 lg:px-6 ${
        sidebarCollapsed ? "lg:left-[72px]" : "lg:left-[256px]"
      }`}
    >
      {/* Left: Toggle + Breadcrumb */}
      <div className="flex min-w-0 items-center gap-3">
        <button onClick={onToggleSidebar} className={iconButton} aria-label="Toggle navigation">
          <Menu size={18} />
        </button>

        <nav aria-label="Breadcrumb" className="hidden min-w-0 md:block">
          <ol className="flex items-center gap-1 text-[13px]">
            <li>
              <Link
                href="/dashboard"
                className={`font-medium transition-colors ${
                  breadcrumbs.length === 0
                    ? "text-slate-900 dark:text-slate-100"
                    : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                }`}
                aria-current={breadcrumbs.length === 0 ? "page" : undefined}
              >
                Dashboard
              </Link>
            </li>
            {breadcrumbs.map((crumb) => (
              <li key={crumb.href} className="flex min-w-0 items-center gap-1">
                <ChevronRight size={14} aria-hidden className="flex-shrink-0 text-slate-300 dark:text-slate-600" />
                <span
                  aria-current={crumb.isLast ? "page" : undefined}
                  className={`truncate ${
                    crumb.isLast
                      ? "font-medium text-slate-900 dark:text-slate-100"
                      : "text-slate-500 dark:text-slate-400"
                  }`}
                >
                  {crumb.label}
                </span>
              </li>
            ))}
          </ol>
        </nav>
        {/* Mobile page title */}
        <span className="max-w-[160px] truncate text-[14px] font-semibold text-slate-900 dark:text-slate-100 md:hidden">
          {breadcrumbs[breadcrumbs.length - 1]?.label || "Dashboard"}
        </span>
      </div>

      {/* Right: Actions */}
      <div className="flex items-center gap-1">
        {/* Find patient (Ctrl/Cmd+K) */}
        <Link
          href="/dashboard/patients?find=1"
          data-search-trigger
          className="mr-1 hidden h-10 w-56 items-center 2xl:w-72 gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-[13.5px] text-slate-600 transition-colors duration-150 hover:border-slate-300 hover:bg-white dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400 dark:hover:bg-slate-800 lg:flex"
        >
          <Search size={14} aria-hidden />
          <span className="flex-1 truncate whitespace-nowrap">Find patient by name, ID or phone</span>
          <kbd className="kbd">{keys.mod}K</kbd>
        </Link>

        {/* Active Chamber */}
        {user.activeChamberName && (
          <a
            href="/select-chamber"
            className="mr-1 hidden h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-[13px] font-semibold text-slate-800 transition-colors duration-150 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 md:inline-flex"
            title="Switch chamber"
          >
            <Building2 size={14} aria-hidden className="text-primary-600 dark:text-primary-400" />
            <span className="max-w-[160px] truncate">{user.activeChamberName}</span>
            <ArrowLeftRight size={12} aria-hidden className="text-slate-400" />
            <span className="sr-only">Switch chamber</span>
          </a>
        )}

        <button onClick={() => window.location.reload()} className={`${iconButton} hidden sm:inline-flex`} title="Refresh" aria-label="Refresh page">
          <RefreshCw size={15} />
        </button>

        <button onClick={() => window.print()} className={`${iconButton} hidden sm:inline-flex`} title={`Print (${keys.mod}P)`} aria-label="Print page">
          <Printer size={15} />
        </button>

        <button
          onClick={toggleFullscreen}
          className={`${iconButton} hidden sm:inline-flex`}
          title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
          aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
        >
          {isFullscreen ? <Minimize size={15} /> : <Maximize size={15} />}
        </button>

        <ThemeToggle />

        <div className="mx-2 h-6 w-px bg-slate-200 dark:bg-slate-700" aria-hidden />

        {/* User */}
        <div className="relative" ref={menuRef}>
          <button
            onClick={() => setShowUserMenu(!showUserMenu)}
            aria-haspopup="menu"
            aria-expanded={showUserMenu}
            className="flex items-center gap-2.5 rounded-md p-1 pr-2 transition-colors duration-150 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-600 font-display text-[13px] font-bold text-white">
              {initials}
            </span>
            <span className="hidden text-left lg:block">
              <span className="block whitespace-nowrap text-[14px] font-semibold leading-tight text-slate-900 dark:text-slate-100">
                {user.firstName} {user.lastName}
              </span>
              <span className="block text-[11px] capitalize leading-tight text-slate-500 dark:text-slate-400">
                {user.userType}
              </span>
            </span>
            <ChevronDown size={14} aria-hidden className="hidden text-slate-400 lg:block" />
          </button>

          {showUserMenu && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setShowUserMenu(false)} aria-hidden />
              <div
                role="menu"
                className="absolute right-0 top-full z-50 mt-2 w-64 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-popover dark:border-slate-700 dark:bg-slate-900"
              >
                <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
                  <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary-400 to-primary-700 text-[12px] font-semibold text-white">
                    {initials}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-slate-900 dark:text-slate-100">
                      {user.firstName} {user.lastName}
                    </p>
                    <p className="truncate text-[12px] text-slate-500 dark:text-slate-400">{user.email}</p>
                  </div>
                </div>
                <div className="py-1">
                  {user.activeChamberName && (
                    <a
                      role="menuitem"
                      href="/select-chamber"
                      className="flex items-center gap-2.5 px-4 py-2 text-[13px] text-slate-700 transition-colors hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Building2 size={15} aria-hidden className="text-slate-400" />
                      Switch chamber
                    </a>
                  )}
                  <a
                    role="menuitem"
                    href={user.userType === "superadmin" ? "/superadmin/account/password" : "/dashboard/account/password"}
                    className="flex items-center gap-2.5 px-4 py-2 text-[13px] text-slate-700 transition-colors hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <KeyRound size={15} aria-hidden className="text-slate-400" />
                    Change password
                  </a>
                  {user.userType === "superadmin" && (
                    <a
                      role="menuitem"
                      href="/superadmin/account/two-factor"
                      className="flex items-center gap-2.5 px-4 py-2 text-[13px] text-slate-700 transition-colors hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <ShieldCheck size={15} aria-hidden className="text-slate-400" />
                      Two-factor sign-in
                    </a>
                  )}
                  {user.userType !== "superadmin" && (
                    <a
                      role="menuitem"
                      href="/dashboard/settings/basic-info"
                      className="flex items-center gap-2.5 px-4 py-2 text-[13px] text-slate-700 transition-colors hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Settings size={15} aria-hidden className="text-slate-400" />
                      Settings
                    </a>
                  )}
                </div>
                <div className="border-t border-slate-100 py-1 dark:border-slate-800">
                  <button
                    role="menuitem"
                    onClick={() => signOut({ callbackUrl: "/login" })}
                    className="flex w-full items-center gap-2.5 px-4 py-2 text-[13px] text-red-600 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
                  >
                    <LogOut size={15} aria-hidden />
                    Sign out
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
