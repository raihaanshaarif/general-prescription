"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { Eye, LogOut, PenLine } from "lucide-react";

type Support = { sessionId: number; canWrite: boolean; until: number; clinicName: string };

/**
 * Shown only to the super admin while working inside a clinic for support: which clinic, whether
 * changes are allowed, time left, and the way back. The clinic's own users never see it.
 */
export function SupportBar({ support }: { support: Support }) {
  const { update } = useSession();
  const [left, setLeft] = useState(support.until - Date.now());
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const t = setInterval(() => setLeft(support.until - Date.now()), 1000);
    return () => clearInterval(t);
  }, [support.until]);

  const call = async (body: Record<string, unknown>) => {
    setBusy(true);
    setError("");
    const res = await fetch(`/api/superadmin/support/${support.sessionId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!res.ok) {
      setBusy(false);
      setError((await res.json().catch(() => null))?.error || "Could not change it");
      return false;
    }
    return true;
  };

  const exit = async () => {
    await call({ action: "end" });
    await update({ supportSessionId: null });
    window.location.href = "/superadmin";
  };
  const toggle = async () => {
    if (!support.canWrite && !asking) return setAsking(true);
    if (await call(support.canWrite ? { action: "view-only" } : { action: "allow-changes", reason })) {
      await update({ supportSessionId: support.sessionId });
      window.location.reload();
    }
  };

  // Time's up: back to the super admin panel
  useEffect(() => {
    if (left <= 0) {
      update({ supportSessionId: null }).then(() => (window.location.href = "/superadmin"));
    }
  }, [left, update]);

  const mm = Math.max(0, Math.floor(left / 60000));
  const ss = Math.max(0, Math.floor((left % 60000) / 1000));
  return (
    <div className={`no-print sticky top-0 z-[55] flex flex-wrap items-center gap-3 px-4 py-2 text-[13px] text-white ${support.canWrite ? "bg-red-700" : "bg-accent-700"}`}>
      <span className="font-semibold">Support: {support.clinicName}</span>
      <span className="inline-flex items-center gap-1 rounded bg-white/15 px-2 py-0.5 text-[12px]">
        {support.canWrite ? <PenLine size={12} /> : <Eye size={12} />} {support.canWrite ? "Changes allowed" : "View only"}
      </span>
      <span className="text-white/80">
        {mm}:{String(ss).padStart(2, "0")} left · not shown to the clinic
      </span>
      <span className="ml-auto flex items-center gap-2">
        {asking && !support.canWrite && (
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="h-7 w-56 rounded border-0 px-2 text-[12px] text-slate-900"
            placeholder="Why changes are needed"
            autoFocus
          />
        )}
        <button type="button" disabled={busy || (asking && !support.canWrite && reason.trim().length < 3)} onClick={toggle} className="rounded bg-white/15 px-2.5 py-1 hover:bg-white/25 disabled:opacity-50">
          {support.canWrite ? "Back to view only" : asking ? "Allow changes" : "Allow changes..."}
        </button>
        <button type="button" disabled={busy} onClick={exit} className="inline-flex items-center gap-1 rounded bg-white px-2.5 py-1 font-medium text-slate-900 hover:bg-white/90">
          <LogOut size={13} /> Exit support
        </button>
      </span>
      {error && <span className="w-full text-[12px] text-red-100">{error}</span>}
    </div>
  );
}
