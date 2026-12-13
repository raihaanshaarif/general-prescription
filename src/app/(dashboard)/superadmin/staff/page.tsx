"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { UserCog, UserPlus, X } from "lucide-react";
import { PLATFORM_ROLES } from "@/lib/platform-roles";
import { PASSWORD_RULE_TEXT } from "@/lib/password-policy";

type Staff = { id: number; username: string; firstName: string; lastName: string; email: string | null; phone: string | null; status: string; platformRole: string; totpEnabled: boolean; currentLogin: string | null; mustChangePassword: boolean; you: boolean };
const blank = { username: "", firstName: "", lastName: "", email: "", phone: "", password: "", platformRole: "support" };

/** Super admin staff: who can sign in to this side, and what each may do. Owner only. */
export default function StaffPage() {
  const { data: session } = useSession();
  const router = useRouter();
  const user = session?.user as { userType?: string } | undefined;
  const [staff, setStaff] = useState<Staff[] | null>(null);
  const [form, setForm] = useState<typeof blank | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await fetch("/api/superadmin/staff");
    if (r.ok) setStaff(await r.json());
  }, []);
  useEffect(() => {
    if (!user) return;
    if (user.userType !== "superadmin") return router.push("/dashboard");
    load();
  }, [user, router, load]);

  const call = async (url: string, method: string, body: unknown, done: string) => {
    setBusy(true);
    const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    setBusy(false);
    const d = await res.json().catch(() => ({}));
    setMsg(res.ok ? { ok: true, text: done } : { ok: false, text: d.error || "Could not do it" });
    if (res.ok) load();
    return res.ok;
  };

  if (!staff) return <div className="py-20 text-center text-slate-400">Loading...</div>;
  const set = (k: keyof typeof blank) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => (f ? { ...f, [k]: e.target.value } : f));

  return (
    <div className="w-full space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-600"><UserCog size={20} className="text-white" /></div>
          <div>
            <h1 className="page-title">Staff</h1>
            <p className="text-sm text-slate-400">Who can sign in to the super admin side, and what each may do</p>
          </div>
        </div>
        {!form && <button className="btn-primary" onClick={() => { setForm(blank); setMsg(null); }}><UserPlus size={15} /> Add staff</button>}
      </div>
      {msg && <div className={`rounded-lg border px-4 py-3 text-sm ${msg.ok ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-red-200 bg-red-50 text-red-700"}`}>{msg.text}</div>}

      <div className="card grid grid-cols-1 gap-2 text-[13px] sm:grid-cols-2">
        {Object.entries(PLATFORM_ROLES).map(([k, r]) => (
          <p key={k}><strong>{r.label}:</strong> <span className="text-slate-600 dark:text-slate-300">{r.note}</span></p>
        ))}
      </div>

      {form && (
        <form
          className="card space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await call("/api/superadmin/staff", "POST", form, `${form.username} added. Give them the username and password; they can change it from their menu.`)) setForm(null);
          }}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">New staff login</h3>
            <button type="button" onClick={() => setForm(null)} aria-label="Close"><X size={16} className="text-slate-400" /></button>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div><label className="form-label">First name *</label><input className="form-input" value={form.firstName} onChange={set("firstName")} required /></div>
            <div><label className="form-label">Last name *</label><input className="form-input" value={form.lastName} onChange={set("lastName")} required /></div>
            <div>
              <label className="form-label">Role *</label>
              <select className="form-input" value={form.platformRole} onChange={set("platformRole")}>
                {Object.entries(PLATFORM_ROLES).map(([k, r]) => <option key={k} value={k}>{r.label}</option>)}
              </select>
            </div>
            <div><label className="form-label">Username *</label><input className="form-input" value={form.username} onChange={set("username")} autoComplete="off" required /></div>
            <div>
              <label className="form-label">Password *</label>
              <input className="form-input" value={form.password} onChange={set("password")} autoComplete="new-password" required />
              <p className="mt-1 text-[11px] text-slate-400">{PASSWORD_RULE_TEXT}</p>
            </div>
            <div><label className="form-label">Phone</label><input className="form-input" value={form.phone} onChange={set("phone")} /></div>
          </div>
          <div className="flex justify-end"><button className="btn-primary" disabled={busy}>Add staff</button></div>
        </form>
      )}

      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400 dark:border-slate-800">
              <th className="px-4 py-2">Name</th><th className="px-4 py-2">Role</th><th className="px-4 py-2">Two-factor</th><th className="px-4 py-2">Last sign-in</th><th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody>
            {staff.map((s) => (
              <tr key={s.id} className={`border-b border-slate-50 dark:border-slate-900 ${s.status !== "active" ? "opacity-60" : ""}`}>
                <td className="px-4 py-2">
                  {s.firstName} {s.lastName} <span className="text-slate-400">({s.username})</span>{s.you && <span className="badge badge-info ml-2">You</span>}
                  {s.status !== "active" && <div className="text-[11px] text-red-600">Turned off</div>}
                </td>
                <td className="px-4 py-2">
                  <select className="form-input h-8 w-auto text-xs" value={s.platformRole} disabled={busy || s.you}
                    onChange={(e) => call(`/api/superadmin/staff/${s.id}`, "PATCH", { action: "role", platformRole: e.target.value }, `${s.username} is now ${PLATFORM_ROLES[e.target.value as keyof typeof PLATFORM_ROLES].label}.`)}>
                    {Object.entries(PLATFORM_ROLES).map(([k, r]) => <option key={k} value={k}>{r.label}</option>)}
                  </select>
                </td>
                <td className="px-4 py-2">
                  {s.totpEnabled ? (
                    <span className="inline-flex items-center gap-2"><span className="badge badge-completed">On</span>
                      {!s.you && <button className="text-[12px] text-red-600 hover:underline" disabled={busy} onClick={() => window.confirm(`Turn off two-factor sign-in for ${s.username} (lost phone)?`) && call(`/api/superadmin/staff/${s.id}`, "PATCH", { action: "reset-two-factor" }, `Two-factor sign-in turned off for ${s.username}. Ask them to set it up again.`)}>turn off</button>}
                    </span>
                  ) : s.you ? <a href="/superadmin/account/two-factor" className="text-[12px] text-primary-700 hover:underline">Set it up</a> : <span className="text-slate-400">Off</span>}
                </td>
                <td className="px-4 py-2 text-[12px] text-slate-500">{s.currentLogin ? new Date(s.currentLogin).toLocaleString("en-GB") : "never"}</td>
                <td className="whitespace-nowrap px-4 py-2 text-right">
                  {!s.you && (
                    <>
                      <button className="btn-ghost btn-sm" disabled={busy} onClick={() => { const p = window.prompt(`New password for ${s.username}. ${PASSWORD_RULE_TEXT}`); if (p) call(`/api/superadmin/staff/${s.id}`, "PATCH", { action: "reset-password", password: p }, `Password of ${s.username} reset.`); }}>Reset password</button>
                      <button className={`btn-ghost btn-sm ${s.status === "active" ? "text-red-600" : "text-emerald-700"}`} disabled={busy}
                        onClick={() => call(`/api/superadmin/staff/${s.id}`, "PATCH", { action: s.status === "active" ? "turn-off" : "turn-on" }, `${s.username} turned ${s.status === "active" ? "off" : "on"}.`)}>
                        {s.status === "active" ? "Turn off" : "Turn on"}
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
