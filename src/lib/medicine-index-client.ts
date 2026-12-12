"use client";

import { unpack, type MedicineIndex } from "@/lib/medicine-index";

let loading: Promise<MedicineIndex | null> | null = null;

/**
 * The medicine list for searching in this browser. Downloaded once per page visit; the browser's
 * own cache means that is normally a tiny "not modified" answer. Null when it could not be loaded
 * (the search then asks the server instead).
 */
export function loadMedicineIndex(): Promise<MedicineIndex | null> {
  loading ??= fetch("/api/medicine-db/index")
    .then(async (r) => (r.ok ? unpack(await r.json()) : null))
    .catch(() => null)
    .then((index) => {
      if (!index) loading = null; // try again next time
      return index;
    });
  return loading;
}
