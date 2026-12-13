"use client";

import { useEffect, useState } from "react";
import { signIn, useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { CrossPattern, PulseLine } from "@/components/ui/medical-art";

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  // Asked for after a right password, when the login has two-factor sign-in turned on
  const [code, setCode] = useState("");
  const [needCode, setNeedCode] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const [notice, setNotice] = useState("");
  const [forgot, setForgot] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("changed")) {
      setNotice("Your password was changed. Sign in with the new password.");
    }
  }, []);

  // Already signed in: go on. The session comes from the server, which re-checks the user and the
  // license, so an ended session shows the form here instead of bouncing back and forth.
  const { data: session, status } = useSession();
  useEffect(() => {
    if (status !== "authenticated") return;
    const user = session?.user as any;
    router.replace(
      user?.userType === "superadmin" ? "/superadmin/overview" : user?.activeChamberId ? "/dashboard" : "/select-chamber"
    );
  }, [status, session, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const result = await signIn("credentials", {
        username,
        password,
        ...(needCode && { code }),
        redirect: false,
      });

      if (result?.error && result.code?.startsWith("license:")) {
        // The page shows the clinic's message from the super admin and the plan's expiry date
        router.push(`/license-expired?t=${encodeURIComponent(result.code.slice("license:".length))}`);
      } else if (result?.error && (result.code === "code-needed" || result.code === "code-wrong")) {
        setNeedCode(true);
        setError(result.code === "code-wrong" ? "That code is not right. Use the newest code in your authenticator app." : "");
      } else if (result?.error) {
        setError(
          result.code === "disabled"
            ? "This login is turned off. Ask your clinic admin to turn it back on."
            : result.code === "too-many"
              ? "Too many tries. Wait 15 minutes, or sign in from a computer you have used before."
              : "Wrong username or password."
        );
      } else {
        router.push("/select-chamber");
        router.refresh();
      }
    } catch {
      setError("An error occurred. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-white dark:bg-slate-950">
      {/* Brand panel */}
      <aside className="relative hidden w-[44%] max-w-[640px] flex-col justify-between overflow-hidden bg-sidebar bg-[linear-gradient(150deg,#0d5f5c_0%,#082a2e_55%,#051c1f_100%)] p-10 text-white lg:flex">
        <CrossPattern className="opacity-[0.06]" />
        <div aria-hidden className="pointer-events-none absolute -bottom-40 -right-40 h-[420px] w-[420px] rounded-full bg-primary-400/25 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -left-24 -top-24 h-[300px] w-[300px] rounded-full bg-accent-500/20 blur-3xl" />
        <PulseLine className="absolute inset-x-0 bottom-24 h-20 w-full text-primary-300/30" />

        <div className="relative flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-primary-300 to-primary-600 shadow-[0_4px_14px_-2px_rgb(67_193_183/0.6)]">
            <span aria-hidden className="text-[17px] font-bold leading-none">℞</span>
          </span>
          <span className="text-[15px] font-semibold tracking-tight">Prescription MS</span>
        </div>

        <div className="relative max-w-md">
          <h2 className="font-display text-[28px] font-bold leading-tight tracking-tight">
            Clinical records, scheduling and billing in one secure workspace.
          </h2>
          <ul className="mt-8 space-y-3 text-[14px] text-slate-300">
            {[
              "Patient records, prescriptions and billing",
              "Appointments across every chamber",
              "Ledger-accurate billing and due collection",
            ].map((line) => (
              <li key={line} className="flex items-start gap-3">
                <svg className="mt-0.5 h-4 w-4 flex-shrink-0 text-primary-300" viewBox="0 0 20 20" fill="currentColor" aria-hidden>
                  <path fillRule="evenodd" d="M16.7 5.3a1 1 0 0 1 0 1.4l-8 8a1 1 0 0 1-1.4 0l-4-4a1 1 0 1 1 1.4-1.4L8 12.6l7.3-7.3a1 1 0 0 1 1.4 0Z" clipRule="evenodd" />
                </svg>
                {line}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-[12px] text-sidebar-muted">
          Access is restricted to authorized clinic personnel. Activity is logged.
        </p>
      </aside>

      {/* Sign-in form */}
      <main className="flex flex-1 items-center justify-center px-6 py-12">
        <div className="w-full max-w-[380px]">
          {/* Phones and tablets hide the brand panel, so the mark sits above the form */}
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-primary-400 to-primary-700 text-white">
              <span aria-hidden className="text-[17px] font-bold leading-none">℞</span>
            </span>
            <span className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-slate-50">Prescription MS</span>
          </div>
          <h1 className="font-display text-[24px] font-bold tracking-tight text-slate-900 dark:text-slate-50">Sign in</h1>
          <p className="mt-1.5 text-[14px] text-slate-500 dark:text-slate-400">
            Use your clinic account to continue.
          </p>

          {notice && !error && (
            <div role="status" className="mt-6 rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-[13px] text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
              {notice}
            </div>
          )}

          {error && (
            <div role="alert" className="mt-6 rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="username" className="form-label">
                Username
              </label>
              <input
                id="username"
                name="username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="form-input h-10"
                placeholder="Enter username"
                autoFocus
                required
              />
            </div>

            <div>
              <label htmlFor="password" className="form-label">
                Password
              </label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="form-input h-10"
                placeholder="Enter password"
                required
              />
            </div>

            {needCode && (
              <div>
                <label htmlFor="code" className="form-label">
                  Authenticator code
                </label>
                <input
                  id="code"
                  name="code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className="form-input h-10 tracking-[0.3em]"
                  placeholder="6-digit code"
                  maxLength={7}
                  autoFocus
                  required
                />
                <p className="mt-1 text-[12px] text-slate-500">Open your authenticator app and type the code shown for this account.</p>
              </div>
            )}

            <div className="flex items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-[13px] text-slate-600 dark:text-slate-400">
                <input type="checkbox" className="h-4 w-4 rounded border-slate-300" defaultChecked />
                Keep me signed in
              </label>
              <button
                type="button"
                onClick={() => setForgot((v) => !v)}
                aria-expanded={forgot}
                className="text-[13px] font-medium text-primary-700 hover:underline dark:text-primary-300"
              >
                Forgot password?
              </button>
            </div>
            {forgot && (
              <p role="status" className="rounded-md bg-slate-50 px-3.5 py-2.5 text-[13px] text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                Ask your clinic admin to reset it under Team. You will be asked to choose a new password when you sign in.
              </p>
            )}

            <button type="submit" disabled={loading} className="btn-primary h-10 w-full">
              {loading ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <div className="mt-8 rounded-md border border-dashed border-slate-300 px-4 py-3 dark:border-slate-700">
            <p className="eyebrow">Demo credentials</p>
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[12px] text-slate-600 dark:text-slate-400">
              <dt className="font-medium text-slate-700 dark:text-slate-300">Admin</dt>
              <dd className="font-mono">demo / demo</dd>
              <dt className="font-medium text-slate-700 dark:text-slate-300">Doctor</dt>
              <dd className="font-mono">doctor / demo</dd>
              <dt className="font-medium text-slate-700 dark:text-slate-300">Staff</dt>
              <dd className="font-mono">staff / demo</dd>
            </dl>
          </div>
        </div>
      </main>
    </div>
  );
}
