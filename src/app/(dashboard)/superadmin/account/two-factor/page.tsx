"use client";

import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";

/** Turn on two-factor sign-in: scan the QR code with an authenticator app, then type a code. */
export default function TwoFactorPage() {
  const [state, setState] = useState<{ enabled: boolean; secret?: string; qr?: string } | null>(null);
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = () => fetch("/api/superadmin/account/two-factor").then(async (r) => r.ok && setState(await r.json()));
  useEffect(() => {
    load();
  }, []);

  const send = async (method: "POST" | "DELETE") => {
    setBusy(true);
    const res = await fetch("/api/superadmin/account/two-factor", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
    setBusy(false);
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return setMsg({ ok: false, text: d.error || "Could not change it" });
    setCode("");
    setMsg({ ok: true, text: method === "POST" ? "Two-factor sign-in is on. You'll be asked for a code each time you sign in." : "Two-factor sign-in is off." });
    load();
  };

  if (!state) return <div className="py-20 text-center text-slate-400">Loading...</div>;
  return (
    <div className="mx-auto max-w-lg space-y-5">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-600"><ShieldCheck size={20} className="text-white" /></div>
        <div>
          <h1 className="page-title">Two-factor sign-in</h1>
          <p className="text-sm text-slate-400">A code from your phone as well as your password</p>
        </div>
      </div>
      {msg && <div className={`rounded-lg border px-4 py-3 text-sm ${msg.ok ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-red-200 bg-red-50 text-red-700"}`}>{msg.text}</div>}
      <div className="card space-y-4">
        {state.enabled ? (
          <>
            <p className="text-sm"><span className="badge badge-completed">On</span> Each sign-in asks for the code from your authenticator app.</p>
            <p className="text-xs text-slate-500">To turn it off, type a current code. If you lose your phone, another owner can turn it off for you on the Staff page.</p>
          </>
        ) : (
          <>
            <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-600 dark:text-slate-300">
              <li>Install an authenticator app (Google Authenticator, Microsoft Authenticator...).</li>
              <li>Scan this code with it, or type the key by hand.</li>
              <li>Type the 6-digit code the app shows.</li>
            </ol>
            {state.qr && <img src={state.qr} alt="QR code to scan with an authenticator app" className="mx-auto h-48 w-48 rounded bg-white p-2" />}
            <p className="break-all text-center font-mono text-xs text-slate-500">{state.secret}</p>
          </>
        )}
        <div className="flex gap-2">
          <input className="form-input tracking-[0.3em]" inputMode="numeric" maxLength={7} value={code} onChange={(e) => setCode(e.target.value)} placeholder="6-digit code" aria-label="Code from the app" />
          {state.enabled ? (
            <button className="btn-secondary" disabled={busy || code.trim().length < 6} onClick={() => send("DELETE")}>Turn off</button>
          ) : (
            <button className="btn-primary" disabled={busy || code.trim().length < 6} onClick={() => send("POST")}>Turn on</button>
          )}
        </div>
      </div>
    </div>
  );
}
