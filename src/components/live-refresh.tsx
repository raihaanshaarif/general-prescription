"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Send this header with a save that happens in the background (autosave), so the screen is not redrawn while the user types. */
export const QUIET_SAVE = { "x-quiet-save": "1" } as const;

/** Whether a finished request changed something on the server that screens may be showing. */
export function isDataChange(method: string, path: string, ok: boolean): boolean {
  if (!ok) return false;
  const m = method.toUpperCase();
  if (m === "GET" || m === "HEAD" || m === "OPTIONS") return false;
  return path.startsWith("/api/") && !path.startsWith("/api/auth/");
}

function quiet(input: RequestInfo | URL, init?: RequestInit): boolean {
  try {
    if (init?.headers && new Headers(init.headers).has("x-quiet-save")) return true;
    return input instanceof Request && input.headers.has("x-quiet-save");
  } catch {
    return false;
  }
}

/**
 * Keeps every screen in step with what was just saved.
 *
 * Next.js keeps a copy of each page already shown. A save that only updates its own form leaves
 * those copies, and the rest of the page it sits on, showing the old values until a reload. So after
 * any successful save anywhere in the app, the copies are dropped and the page in view is fetched
 * again. What the user has typed stays as it is: only server data is replaced.
 */
export function LiveRefresh() {
  const router = useRouter();

  useEffect(() => {
    const original = window.fetch;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // A background save happened: the copies are out of date, but the screen is left alone until the user moves
    let stale = false;

    const refreshSoon = () => {
      clearTimeout(timer);
      // Several saves in a row (a form that makes two requests) redraw once
      timer = setTimeout(() => {
        stale = false;
        router.refresh();
      }, 150);
    };

    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const res = await original(input, init);
      try {
        const method = init?.method ?? (input instanceof Request ? input.method : "GET");
        const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        const parsed = new URL(url, window.location.origin);
        if (parsed.origin === window.location.origin && isDataChange(method, parsed.pathname, res.ok)) {
          if (quiet(input, init)) stale = true;
          else refreshSoon();
        }
      } catch {
        // Never let this get in the way of the request itself
      }
      return res;
    };

    // Back and Forward show the kept copy of a page: bring it up to date if something was saved since
    const onMove = () => {
      if (stale) refreshSoon();
    };
    window.addEventListener("popstate", onMove);

    return () => {
      window.fetch = original;
      window.removeEventListener("popstate", onMove);
      clearTimeout(timer);
    };
  }, [router]);

  return null;
}
