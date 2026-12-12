"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

export type PhoneMatch = { id: number; patientNo: number; name: string; gender: string | null; age: number | null; phone: string | null };
const nameKey = (name: string) => name.toLowerCase().replace(/[.\s]+/g, " ").trim();

/**
 * While a patient is being registered or edited: who already has this phone number. A family can share
 * a number, so it is only a notice, unless one of them has the same name: then it is the same
 * person, and `onBlocked(true)` tells the form not to save.
 */
export function PhoneMatches({
  phone,
  name,
  onBlocked,
  onUse,
  excludeId,
}: {
  phone: string;
  name: string;
  onBlocked?: (blocked: boolean) => void;
  /** Booking: use the existing patient instead. Without it, each name links to the patient's page. */
  onUse?: (p: PhoneMatch) => void;
  /** Editing a patient: leave that patient out of the list */
  excludeId?: number;
}) {
  const [matches, setMatches] = useState<PhoneMatch[]>([]);
  useEffect(() => {
    if (phone.replace(/\D/g, "").length < 6) return setMatches([]);
    let stale = false;
    const t = setTimeout(async () => {
      const r = await fetch(`/api/patients/by-phone?phone=${encodeURIComponent(phone)}`).catch(() => null);
      const found: PhoneMatch[] = r?.ok ? await r.json() : [];
      if (!stale) setMatches(excludeId ? found.filter((m) => m.id !== excludeId) : found);
    }, 350);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [phone, excludeId]);

  const twin = name.trim() ? matches.find((m) => nameKey(m.name) === nameKey(name)) : undefined;
  useEffect(() => {
    onBlocked?.(!!twin);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!twin]);

  if (!matches.length) return null;
  return (
    <div
      role="alert"
      className={`rounded-md border p-3 text-[13px] ${
        twin
          ? "border-red-200 bg-red-50 text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200"
          : "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
      }`}
    >
      <p className="font-semibold">
        {twin
          ? `${twin.name} is already registered with this phone number. This looks like the same patient, so it can't be ${excludeId ? "saved under this name and number" : "added again"}.`
          : `This phone number already has ${matches.length} patient${matches.length === 1 ? "" : "s"}. Check that this is not one of them:`}
      </p>
      <ul className="mt-1.5 space-y-1">
        {matches.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-2">
            <span className={twin?.id === p.id ? "font-semibold" : ""}>
              {p.name} <span className="font-mono text-[11px] opacity-80">PIDN-{p.patientNo}</span>
              <span className="opacity-80">{[p.gender, p.age != null ? `${p.age} yrs` : null].filter(Boolean).length > 0 && ` · ${[p.gender, p.age != null ? `${p.age} yrs` : null].filter(Boolean).join(", ")}`}</span>
            </span>
            {onUse ? (
              <button type="button" onClick={() => onUse(p)} className="btn-secondary btn-sm">Use this patient</button>
            ) : (
              <Link href={`/dashboard/patients/${p.id}`} className="btn-secondary btn-sm">Open</Link>
            )}
          </li>
        ))}
      </ul>
      {!twin && <p className="mt-1.5 text-[12px] opacity-80">A different person on the same number (family) {excludeId ? "is fine" : "can still be added"}.</p>}
    </div>
  );
}
