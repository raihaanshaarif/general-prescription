"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { redirect } from "next/navigation";
import { Sidebar } from "@/components/layout/sidebar";
import { Navbar } from "@/components/layout/navbar";
import { KeyboardShortcuts } from "@/components/keyboard-shortcuts";
import { SessionGuard } from "@/components/session-guard";
import { LiveRefresh } from "@/components/live-refresh";
import { SupportBar } from "@/components/support/support-bar";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { data: session, status } = useSession();
  const [sidebarPinnedCollapsed, setSidebarCollapsed] = useState(false);
  // Screens that need the full width (the prescription editor) fold the sidebar away while open
  const [focusMode, setFocusMode] = useState(false);
  const sidebarCollapsed = sidebarPinnedCollapsed || focusMode;

  useEffect(() => {
    const onFocusMode = (e: Event) => setFocusMode(Boolean((e as CustomEvent<boolean>).detail));
    window.addEventListener("dm:focus-mode", onFocusMode);
    return () => window.removeEventListener("dm:focus-mode", onFocusMode);
  }, []);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  if (status === "loading") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="flex flex-col items-center gap-4">
          <div className="relative">
            <div className="w-10 h-10 border-[2px] border-slate-200 dark:border-slate-800 rounded-full"></div>
            <div className="absolute inset-0 w-10 h-10 border-[2px] border-primary-600 border-t-transparent rounded-full animate-spin"></div>
          </div>
          <p className="text-[13px] text-slate-500 dark:text-slate-400 font-medium tracking-tight">Loading workspace...</p>
        </div>
      </div>
    );
  }

  if (status === "unauthenticated") {
    redirect("/login");
  }

  const user = session?.user as any;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-[60] focus:rounded-md focus:bg-white focus:px-3 focus:py-2 focus:text-[13px] focus:font-medium focus:text-primary-700 focus:shadow-popover"
      >
        Skip to main content
      </a>
      {user?.support && <SupportBar support={user.support} />}
      <KeyboardShortcuts />
      <SessionGuard />
      <LiveRefresh />

      {/* Mobile overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/50 backdrop-blur-[2px] lg:hidden"
          aria-hidden
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar - hidden on mobile unless menu open */}
      <div className={`lg:block ${mobileMenuOpen ? "block" : "hidden"}`}>
        <Sidebar
          userType={user?.userType || "staff"}
          features={user?.features ?? null}
          platformRole={user?.platformRole ?? null}
          collapsed={sidebarCollapsed}
          onMenuItemClick={() => {
            // Close mobile menu on menu item click
            if (window.innerWidth < 1024) {
              setMobileMenuOpen(false);
            }
          }}
        />
      </div>

      <Navbar
        user={{
          firstName: user?.firstName || "User",
          lastName: user?.lastName || "",
          email: user?.email || "",
          picture: user?.picture || "default-avatar.png",
          userType: user?.userType || "staff",
          subscriptionPlan: user?.subscriptionPlan || "free",
          activeChamberName: user?.activeChamberName || null,
          activeChamberId: user?.activeChamberId || null,
        }}
        companyName="Dental Care Clinic"
        companyTagline="Your Smile, Our Priority"
        sidebarCollapsed={sidebarCollapsed}
        onToggleSidebar={() => {
          // On mobile: toggle mobile menu. On desktop: collapse sidebar.
          if (window.innerWidth < 1024) {
            setMobileMenuOpen(!mobileMenuOpen);
          } else {
            setSidebarCollapsed(!sidebarCollapsed);
            setFocusMode(false);
          }
        }}
      />
      <main
        id="main-content"
        tabIndex={-1}
        className={`pt-[56px] min-h-screen outline-none transition-[margin] duration-200 ease-out ${
          sidebarCollapsed ? "lg:ml-[72px]" : "lg:ml-[256px]"
        } ml-0`}
      >
        <div className="mx-auto w-full p-4 sm:p-6 lg:px-8 min-[1800px]:px-10">{children}</div>
      </main>
    </div>
  );
}
