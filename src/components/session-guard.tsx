"use client";

import { useSession } from "next-auth/react";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Monitors session status and redirects to login when session expires.
 * Shows a brief message before redirecting.
 */
export function SessionGuard() {
  const { status } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (status === "unauthenticated") {
      // Session expired — redirect to login
      router.push("/login");
    }
  }, [status, router]);

  // Periodically check session validity (every 5 minutes)
  useEffect(() => {
    const interval = setInterval(async () => {
      try {
        const res = await fetch("/api/auth/session");
        const data = await res.json();
        if (!data?.user) {
          router.push("/login");
        }
      } catch {
        // Network error — don't redirect, might be offline
      }
    }, 5 * 60 * 1000); // 5 minutes

    return () => clearInterval(interval);
  }, [router]);

  return null;
}
