"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import { Eye, PenLine } from "lucide-react";

/** Open a clinic as its Support login: view only, or with changes allowed (with a reason). */
export function SupportOpen({ clinicId, clinicName }: { clinicId: number; clinicName: string }) {
  const { update } = useSession();
  const [withChanges, setWithChanges] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const open = async (canWrite: boolean) => {
    setBusy(true);
    setError("");
    const res = await fetch("/api/superadmin/support", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ licenseId: clinicId, canWrite, reason: canWrite ? reason : null }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setBusy(false);
      return setError(data.error || "Could not open the clinic");
    }
    await update({ supportSessionId: data.id });
    window.location.href = "/dashboard";
  };

  return (
    <div className="space-y-2 rounded-lg border border-accent-200 bg-accent-50/50 p-3 dark:border-accent-700/40 dark:bg-accent-500/10">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium text-slate-700 dark:text-slate-200">Support</span>
        <button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={() => open(false)}>
          <Eye size={14} /> Open {clinicName} (view only)
        </button>
        <button type="button" className="btn-ghost btn-sm" disabled={busy} onClick={() => setWithChanges(!withChanges)}>
          <PenLine size={14} /> Open with changes...
        </button>
      </div>
      {withChanges && (
        <div className="flex flex-wrap items-center gap-2">
          <input className="form-input max-w-md" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why changes are needed (kept in the support log)" />
          <button type="button" className="btn-primary btn-sm" disabled={busy || reason.trim().length < 3} onClick={() => open(true)}>
            Open with changes
          </button>
        </div>
      )}
      <p className="text-xs text-slate-500">
        You see the clinic as its admin, for 30 minutes. The clinic is not notified and nothing appears in its activity log; every page and change is kept in the Support log. Changes you make show &quot;Support&quot; as their author.
      </p>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
