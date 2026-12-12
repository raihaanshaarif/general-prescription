"use client";

import { useCallback, useEffect, useState } from "react";
import { KeyRound, LogOut, Power, StickyNote } from "lucide-react";
import { PASSWORD_RULE_TEXT } from "@/lib/password-policy";

type Login = { id: number; username: string; firstName: string; lastName: string; userType: string; practicesAsDoctor: boolean; status: string; phone: string | null; currentLogin: string | null; mustChangePassword: boolean };
type Note = { id: number; body: string; by: string; createdAt: string };
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "never");

/** A clinic's logins (with help actions) and the platform's notes about it. */
export function ClinicPeople({ clinicId, canManageUsers, canNote }: { clinicId: number; canManageUsers: boolean; canNote: boolean }) {
  const [users, setUsers] = useState<Login[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  // The login whose password is being reset, with the new password
  const [resetting, setResetting] = useState<{ id: number; password: string; show: boolean; signOut: boolean } | null>(null);

  const load = useCallback(async () => {
    const [u, n] = await Promise.all([fetch(`/api/superadmin/licenses/${clinicId}/users`), fetch(`/api/superadmin/licenses/${clinicId}/notes`)]);
    if (u.ok) setUsers(await u.json());
    if (n.ok) setNotes(await n.json());
  }, [clinicId]);
  useEffect(() => {
    load();
  }, [load]);

  const act = async (u: Login, body: Record<string, unknown>, done: string) => {
    setBusy(true);
    const res = await fetch(`/api/superadmin/licenses/${clinicId}/users/${u.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    setBusy(false);
    const d = await res.json().catch(() => ({}));
    setMsg(res.ok ? { ok: true, text: done } : { ok: false, text: d.error || "Could not do it" });
    load();
    return res.ok;
  };
  const suggest = () => {
    // Easy to read out on the phone: a word-like part, digits, no look-alike letters
    const letters = "abcdefghjkmnpqrstuvwxyz";
    const pick = (n: number, from: string) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => from[b % from.length]).join("");
    return `${pick(1, letters.toUpperCase())}${pick(5, letters)}${pick(4, "23456789")}`;
  };
  const saveReset = async (u: Login) => {
    if (!resetting) return;
    const ok = await act(
      u,
      { action: "reset-password", password: resetting.password, signOut: resetting.signOut },
      `Password of ${u.username} is now: ${resetting.password} . Tell them; it works as it is, and they can change it later from their menu.`
    );
    if (ok) setResetting(null);
  };
  const addNote = async () => {
    setBusy(true);
    const res = await fetch(`/api/superadmin/licenses/${clinicId}/notes`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body: note }) });
    setBusy(false);
    if (res.ok) {
      setNote("");
      load();
    }
  };
  const last = users.map((u) => u.currentLogin).filter(Boolean).sort().pop() ?? null;

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <h4 className="text-sm font-medium text-slate-700 dark:text-slate-200">
          Logins <span className="font-normal text-slate-400">· last sign-in {when(last)}</span>
        </h4>
        {msg && <p className={`text-sm ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>{msg.text}</p>}
        <table className="w-full text-[13px]">
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className={`border-t border-slate-100 dark:border-slate-800 ${u.status !== "active" ? "opacity-60" : ""}`}>
                <td className="py-1.5">
                  {u.firstName} {u.lastName} <span className="text-slate-400">({u.username})</span>
                  <div className="text-[11px] text-slate-400">
                    {u.userType}{u.practicesAsDoctor ? ", doctor" : ""}{u.phone ? ` · ${u.phone}` : ""} · {u.status !== "active" ? "turned off" : `last sign-in ${when(u.currentLogin)}`}
                  </div>
                  {resetting?.id === u.id && (
                    <div className="mt-2 space-y-1.5 rounded border border-slate-200 p-2 dark:border-slate-700">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <input
                          type={resetting.show ? "text" : "password"}
                          className="form-input h-8 w-48 text-xs"
                          value={resetting.password}
                          onChange={(e) => setResetting({ ...resetting, password: e.target.value })}
                          placeholder="New password"
                          autoComplete="new-password"
                          autoFocus
                          aria-label={`New password for ${u.username}`}
                        />
                        <button type="button" className="btn-ghost btn-sm text-[12px]" onClick={() => setResetting({ ...resetting, show: !resetting.show })}>{resetting.show ? "Hide" : "Show"}</button>
                        <button type="button" className="btn-ghost btn-sm text-[12px]" onClick={() => setResetting({ ...resetting, password: suggest(), show: true })}>Suggest one</button>
                      </div>
                      <p className="text-[11px] text-slate-400">{PASSWORD_RULE_TEXT} It works as given; they can change it later from their menu.</p>
                      <label className="flex items-center gap-1.5 text-[12px]">
                        <input type="checkbox" checked={resetting.signOut} onChange={(e) => setResetting({ ...resetting, signOut: e.target.checked })} />
                        Sign them out on other devices
                      </label>
                      <div className="flex gap-1.5">
                        <button type="button" className="btn-primary btn-sm" disabled={busy || !resetting.password} onClick={() => saveReset(u)}>Set password</button>
                        <button type="button" className="btn-ghost btn-sm" onClick={() => setResetting(null)}>Cancel</button>
                      </div>
                    </div>
                  )}
                </td>
                {canManageUsers && (
                  <td className="whitespace-nowrap py-1.5 text-right">
                    <button type="button" className="btn-secondary btn-sm mr-1" disabled={busy} onClick={() => { setMsg(null); setResetting({ id: u.id, password: "", show: false, signOut: true }); }}>
                      <KeyRound size={13} /> Reset password
                    </button>
                    <button type="button" className="btn-ghost btn-icon btn-sm" disabled={busy} title="Sign out everywhere" aria-label="Sign out everywhere" onClick={() => act(u, { action: "sign-out" }, `${u.username} signed out everywhere.`)}><LogOut size={14} /></button>
                    <button type="button" className={`btn-ghost btn-icon btn-sm ${u.status === "active" ? "text-red-600" : "text-emerald-700"}`} disabled={busy} title={u.status === "active" ? "Turn the login off" : "Turn the login on"} aria-label="Turn on or off"
                      onClick={() => act(u, { action: u.status === "active" ? "turn-off" : "turn-on" }, `${u.username} turned ${u.status === "active" ? "off" : "on"}.`)}>
                      <Power size={14} />
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="space-y-2">
        <h4 className="flex items-center gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-200"><StickyNote size={14} /> Notes <span className="font-normal text-slate-400">· only super admins see these</span></h4>
        {canNote && (
          <div className="flex gap-2">
            <input className="form-input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Called the owner, promised payment by Friday..." onKeyDown={(e) => { if (e.key === "Enter" && note.trim()) addNote(); }} />
            <button type="button" className="btn-secondary btn-sm" disabled={busy || !note.trim()} onClick={addNote}>Add</button>
          </div>
        )}
        <ul className="space-y-1.5 text-[13px]">
          {notes.map((n) => (
            <li key={n.id} className="rounded bg-slate-50 px-3 py-1.5 dark:bg-slate-900">
              <span className="whitespace-pre-line">{n.body}</span>
              <div className="text-[11px] text-slate-400">{when(n.createdAt)}{n.by ? ` · ${n.by}` : ""}</div>
            </li>
          ))}
          {notes.length === 0 && <li className="text-slate-400">No notes yet</li>}
        </ul>
      </div>
    </div>
  );
}
