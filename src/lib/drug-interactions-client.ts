"use client";

import type { InteractionBundle } from "@/lib/drug-interactions";

let loading: Promise<InteractionBundle | null> | null = null;

/**
 * The interaction lists for checking in this browser. Downloaded once per page visit; the browser's
 * own cache means that is normally a tiny "not modified" answer. Null when they could not be loaded.
 */
export function loadInteractionBundle(): Promise<InteractionBundle | null> {
  loading ??= fetch("/api/drug-interactions")
    .then(async (r) => (r.ok ? ((await r.json()) as InteractionBundle) : null))
    .catch(() => null)
    .then((bundle) => {
      if (!bundle) loading = null; // try again next time
      return bundle;
    });
  return loading;
}
