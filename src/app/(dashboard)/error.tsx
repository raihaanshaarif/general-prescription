"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { AlertCircle, RefreshCw } from "lucide-react";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const onDashboard = usePathname() === "/dashboard";
  useEffect(() => {
    console.error("Dashboard error:", error);
  }, [error]);

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6">
      <div className="max-w-md text-center">
        <div className="w-14 h-14 bg-red-50 dark:bg-red-950 rounded-full flex items-center justify-center mx-auto mb-4">
          <AlertCircle size={28} className="text-red-500" />
        </div>
        <h2 className="text-lg font-semibold text-slate-800 dark:text-slate-200 mb-2">
          This page didn&apos;t load
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">
          Nothing you saved is lost. Try again, or carry on from another page.
        </p>
        <div className="flex gap-3 justify-center">
          <button onClick={reset} className="btn-primary">
            <RefreshCw size={15} />
            Try again
          </button>
          {/* On the dashboard itself, offer a page that does not depend on it */}
          <a href={onDashboard ? "/dashboard/appointments/today" : "/dashboard"} className="btn-secondary">
            {onDashboard ? "Open today’s appointments" : "Go to the dashboard"}
          </a>
        </div>
        {error.digest && (
          <p className="text-xs text-slate-400 dark:text-slate-400 mt-4">
            Error ID: {error.digest}
          </p>
        )}
      </div>
    </div>
  );
}
