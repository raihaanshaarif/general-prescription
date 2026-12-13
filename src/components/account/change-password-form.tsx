"use client";

import { useEffect, useState } from "react";
import { signOut } from "next-auth/react";
import { KeyRound, LogOut, Save } from "lucide-react";
import { PASSWORD_MIN_LENGTH, PASSWORD_RULE_TEXT } from "@/lib/password-policy";

export function ChangePasswordForm() {
  const [form, setForm] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const [required, setRequired] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  // Sent here by the app when the password must be replaced before anything else
  useEffect(() => {
    setRequired(new URLSearchParams(window.location.search).has("required"));
  }, []);

  const mismatch = form.confirm.length > 0 && form.confirm !== form.newPassword;

  const signOutEverywhere = async () => {
    setSigningOut(true);
    await fetch("/api/account/sign-out-everywhere", { method: "POST" }).catch(() => null);
    await signOut({ callbackUrl: "/login" });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.newPassword !== form.confirm) {
      setMessage({ ok: false, text: "The two new passwords do not match" });
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/account/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: form.currentPassword, newPassword: form.newPassword }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setMessage({ ok: false, text: data?.error || "Could not change the password" });
      } else {
        setMessage({ ok: true, text: "Password changed. Signing you out so you can log in with the new password..." });
        setForm({ currentPassword: "", newPassword: "", confirm: "" });
        // The change ended every session, this one included
        setTimeout(() => signOut({ callbackUrl: "/login?changed=1" }), 1200);
      }
    } catch {
      setMessage({ ok: false, text: "Could not change the password" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-md mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 bg-primary-600 rounded-lg flex items-center justify-center">
          <KeyRound size={20} className="text-white" />
        </div>
        <div>
          <h1 className="page-title">Change Password</h1>
          <p className="text-sm text-slate-400 mt-0.5">For your own login</p>
        </div>
      </div>

      {required && !message && (
        <div role="alert" className="px-4 py-3 rounded-lg text-sm border bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-200 border-amber-200 dark:border-amber-400/20">
          Please choose a new password before you continue. Your current password was set by an administrator or does not meet the password rules.
        </div>
      )}

      {message && (
        <div
          role="status"
          className={`px-4 py-3 rounded-lg text-sm border ${
            message.ok
              ? "bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-slate-800"
              : "bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-300 border-red-200 dark:border-slate-800"
          }`}
        >
          {message.text}
        </div>
      )}

      <form onSubmit={handleSubmit} className="card space-y-4">
        <div>
          <label className="form-label" htmlFor="cp-current">Current password</label>
          <input
            id="cp-current"
            type="password"
            autoComplete="current-password"
            required
            value={form.currentPassword}
            onChange={(e) => setForm({ ...form, currentPassword: e.target.value })}
            className="form-input"
          />
        </div>
        <div>
          <label className="form-label" htmlFor="cp-new">New password</label>
          <input
            id="cp-new"
            type="password"
            autoComplete="new-password"
            required
            minLength={PASSWORD_MIN_LENGTH}
            maxLength={100}
            value={form.newPassword}
            onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
            className="form-input"
          />
          <p className="form-hint">{PASSWORD_RULE_TEXT}</p>
        </div>
        <div>
          <label className="form-label" htmlFor="cp-confirm">Type the new password again</label>
          <input
            id="cp-confirm"
            type="password"
            autoComplete="new-password"
            required
            value={form.confirm}
            onChange={(e) => setForm({ ...form, confirm: e.target.value })}
            className="form-input"
            aria-invalid={mismatch}
          />
          {mismatch && <p className="mt-1 text-xs text-red-600 dark:text-red-400">The two new passwords do not match</p>}
        </div>
        <div className="flex justify-end pt-2">
          <button type="submit" disabled={saving || mismatch} className="btn-primary disabled:opacity-50">
            <Save size={15} />
            {saving ? "Saving..." : "Change Password"}
          </button>
        </div>
      </form>

      <div className="card flex items-center justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-slate-800 dark:text-slate-100">Sign out on every device</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Use this if you logged in on a computer you no longer use, or think someone else has your login.</p>
        </div>
        <button type="button" onClick={signOutEverywhere} disabled={signingOut} className="btn-secondary btn-sm shrink-0 disabled:opacity-50">
          <LogOut size={14} />
          {signingOut ? "Signing out..." : "Sign out everywhere"}
        </button>
      </div>
    </div>
  );
}
