"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Save, Settings } from "lucide-react";

type Form = {
  graceDays: string;
  invoiceDueDays: string;
  companyName: string;
  companyAddress: string;
  companyPhone: string;
  companyEmail: string;
  paymentNote: string;
};

/** Platform settings: the company on invoices, how to pay, due days and grace days. */
export default function PlatformSettingsPage() {
  const { data: session } = useSession();
  const router = useRouter();
  const user = session?.user as { userType?: string } | undefined;
  const [f, setF] = useState<Form | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    if (user.userType !== "superadmin") return router.push("/dashboard");
    fetch("/api/superadmin/settings").then(async (r) => {
      const s = await r.json();
      setF({
        graceDays: String(s.graceDays ?? 7),
        invoiceDueDays: String(s.invoiceDueDays ?? 7),
        companyName: s.companyName ?? "",
        companyAddress: s.companyAddress ?? "",
        companyPhone: s.companyPhone ?? "",
        companyEmail: s.companyEmail ?? "",
        paymentNote: s.paymentNote ?? "",
      });
    });
  }, [user, router]);

  if (!f) return <div className="py-20 text-center text-slate-400">Loading...</div>;
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const res = await fetch("/api/superadmin/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        graceDays: Number(f.graceDays),
        invoiceDueDays: Number(f.invoiceDueDays),
        companyName: f.companyName || null,
        companyAddress: f.companyAddress || null,
        companyPhone: f.companyPhone || null,
        companyEmail: f.companyEmail || null,
        paymentNote: f.paymentNote || null,
      }),
    });
    setBusy(false);
    const d = await res.json().catch(() => ({}));
    setNotice(res.ok ? { ok: true, text: "Settings saved." } : { ok: false, text: d.error || "Could not save" });
  };

  return (
    <form onSubmit={save} className="mx-auto max-w-3xl space-y-5">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-600">
          <Settings size={20} className="text-white" />
        </div>
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="text-sm text-slate-400">Your company on invoices, and how subscriptions end</p>
        </div>
      </div>
      {notice && (
        <div className={`rounded-lg border px-4 py-3 text-sm ${notice.ok ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-red-200 bg-red-50 text-red-700"}`}>{notice.text}</div>
      )}
      <div className="card space-y-3">
        <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">On invoices and receipts</h3>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="md:col-span-2">
            <label className="form-label">Company name</label>
            <input className="form-input" value={f.companyName} onChange={set("companyName")} />
          </div>
          <div className="md:col-span-2">
            <label className="form-label">Address</label>
            <textarea className="form-input" rows={2} value={f.companyAddress} onChange={set("companyAddress")} />
          </div>
          <div>
            <label className="form-label">Phone</label>
            <input className="form-input" value={f.companyPhone} onChange={set("companyPhone")} />
          </div>
          <div>
            <label className="form-label">Email</label>
            <input className="form-input" value={f.companyEmail} onChange={set("companyEmail")} />
          </div>
          <div className="md:col-span-2">
            <label className="form-label">How to pay</label>
            <textarea className="form-input" rows={3} value={f.paymentNote} onChange={set("paymentNote")} placeholder={"bKash (merchant): 01XXXXXXXXX\nBank: ... A/C ..."} />
            <p className="mt-1 text-[11px] text-slate-400">Printed on unpaid invoices.</p>
          </div>
          <div>
            <label className="form-label">Invoices due after (days)</label>
            <input type="number" min="0" max="90" className="form-input" value={f.invoiceDueDays} onChange={set("invoiceDueDays")} />
          </div>
        </div>
      </div>
      <div className="card space-y-2">
        <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">When a subscription ends</h3>
        <div className="flex items-center gap-2">
          <input type="number" min="0" max="90" className="form-input w-24" value={f.graceDays} onChange={set("graceDays")} aria-label="Grace days" />
          <span className="text-sm">grace days, then the clinic is locked until renewed</span>
        </div>
      </div>
      <div className="flex justify-end">
        <button className="btn-primary" disabled={busy}><Save size={15} /> {busy ? "Saving..." : "Save settings"}</button>
      </div>
    </form>
  );
}
