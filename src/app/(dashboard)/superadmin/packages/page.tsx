"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Package as PackageIcon, Pencil, Plus, Save, Trash2, X } from "lucide-react";
import { FEATURES } from "@/lib/license-stage";
import { durationLabel, limitText, type PackageOption } from "@/components/superadmin/subscription-panel";

type Pkg = PackageOption & { description: string | null; sortOrder: number; clinics: number; legacyClinics: number };
type Form = {
  id?: number;
  name: string;
  description: string;
  price: string;
  durationUnit: string;
  durationValue: string;
  maxChambers: string;
  maxUsers: string;
  maxPatients: string;
  allFeatures: boolean;
  features: string[];
  isTrial: boolean;
  isActive: boolean;
  sortOrder: string;
};
const blank: Form = {
  name: "",
  description: "",
  price: "",
  durationUnit: "months",
  durationValue: "12",
  maxChambers: "",
  maxUsers: "",
  maxPatients: "",
  allFeatures: true,
  features: [],
  isTrial: false,
  isActive: true,
  sortOrder: "0",
};
const num = (v: string) => (v.trim() === "" ? null : Number(v));
const taka = (n: number) => `৳${n.toLocaleString("en-IN")}`;

/** The packages the super admin sells, and how long clinics keep working after one ends. */
export default function PackagesPage() {
  const { data: session } = useSession();
  const router = useRouter();
  const user = session?.user as { userType?: string } | undefined;
  const [packages, setPackages] = useState<Pkg[] | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const p = await fetch("/api/superadmin/packages");
    if (p.ok) setPackages(await p.json());
  }, []);
  useEffect(() => {
    if (!user) return;
    if (user.userType !== "superadmin") return router.push("/dashboard");
    load();
  }, [user, router, load]);

  const send = async (url: string, method: string, body?: unknown) => {
    setBusy(true);
    const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setNotice({ ok: false, text: data.error || "Something went wrong" });
      return null;
    }
    return data;
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    const body = {
      name: form.name,
      description: form.description || null,
      price: Number(form.price) || 0,
      durationUnit: form.durationUnit,
      durationValue: form.durationUnit === "lifetime" ? null : num(form.durationValue),
      maxChambers: num(form.maxChambers),
      maxUsers: num(form.maxUsers),
      maxPatients: num(form.maxPatients),
      allFeatures: form.allFeatures,
      features: form.allFeatures ? [] : form.features,
      isTrial: form.isTrial,
      isActive: form.isActive,
      sortOrder: Number(form.sortOrder) || 0,
    };
    const done = await send(form.id ? `/api/superadmin/packages/${form.id}` : "/api/superadmin/packages", form.id ? "PUT" : "POST", body);
    if (!done) return;
    setNotice({ ok: true, text: form.id ? `${done.name} saved. Clinics already on it keep their terms until their next renewal.` : `${done.name} created.` });
    setForm(null);
    load();
  };

  const remove = async (p: Pkg) => {
    if (!window.confirm(`Delete ${p.name}?`)) return;
    if (await send(`/api/superadmin/packages/${p.id}`, "DELETE")) {
      setNotice({ ok: true, text: `${p.name} deleted.` });
      load();
    }
  };

  const moveLegacy = async (p: Pkg) => {
    if (!window.confirm(`Put the ${p.legacyClinics} existing clinic${p.legacyClinics === 1 ? "" : "s"} on ${p.name}, starting today? Their limits, features and end date become the package's.`)) return;
    const done = await send(`/api/superadmin/packages/${p.id}/apply-legacy`, "POST");
    if (done) {
      setNotice({ ok: true, text: `${done.moved} clinic${done.moved === 1 ? "" : "s"} moved onto ${done.packageName}.` });
      load();
    }
  };


  const edit = (p: Pkg) =>
    setForm({
      id: p.id,
      name: p.name,
      description: p.description ?? "",
      price: String(p.price),
      durationUnit: p.durationUnit,
      durationValue: p.durationValue ? String(p.durationValue) : "",
      maxChambers: p.maxChambers ? String(p.maxChambers) : "",
      maxUsers: p.maxUsers ? String(p.maxUsers) : "",
      maxPatients: p.maxPatients ? String(p.maxPatients) : "",
      allFeatures: p.allFeatures,
      features: p.features,
      isTrial: p.isTrial,
      isActive: p.isActive,
      sortOrder: String(p.sortOrder),
    });

  if (!packages) return <div className="py-20 text-center text-slate-400">Loading...</div>;
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setForm((f) => (f ? { ...f, [k]: e.target.value } : f));

  return (
    <div className="w-full space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-600">
            <PackageIcon size={20} className="text-white" />
          </div>
          <div>
            <h1 className="page-title">Packages</h1>
            <p className="text-sm text-slate-400">What you sell: price, duration, limits and features</p>
          </div>
        </div>
        {!form && (
          <button className="btn-primary" onClick={() => { setForm(blank); setNotice(null); }}>
            <Plus size={15} /> New package
          </button>
        )}
      </div>

      {notice && (
        <div className={`rounded-lg border px-4 py-3 text-sm ${notice.ok ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" : "border-red-200 bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300"}`}>
          {notice.text}
        </div>
      )}

      {form && (
        <form onSubmit={save} className="card space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">{form.id ? `Edit ${form.name}` : "New package"}</h3>
            <button type="button" className="text-slate-400 hover:text-slate-600" onClick={() => setForm(null)} aria-label="Close"><X size={16} /></button>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="md:col-span-2">
              <label className="form-label">Name *</label>
              <input className="form-input" value={form.name} onChange={set("name")} placeholder="Professional – Yearly" required />
            </div>
            <div>
              <label className="form-label">Price (৳) *</label>
              <input type="number" min="0" className="form-input" value={form.price} onChange={set("price")} required />
            </div>
            <div>
              <label className="form-label">Duration</label>
              <div className="flex gap-2">
                {form.durationUnit !== "lifetime" && <input type="number" min="1" className="form-input w-24" value={form.durationValue} onChange={set("durationValue")} required />}
                <select className="form-input" value={form.durationUnit} onChange={set("durationUnit")}>
                  <option value="months">months</option>
                  <option value="days">days</option>
                  <option value="lifetime">Lifetime</option>
                </select>
              </div>
            </div>
            <div className="md:col-span-2">
              <label className="form-label">Description</label>
              <input className="form-input" value={form.description} onChange={set("description")} placeholder="Shown to you when choosing a package" />
            </div>
            <div>
              <label className="form-label">Chambers</label>
              <input type="number" min="1" className="form-input" value={form.maxChambers} onChange={set("maxChambers")} placeholder="Unlimited" />
            </div>
            <div>
              <label className="form-label">Active users</label>
              <input type="number" min="1" className="form-input" value={form.maxUsers} onChange={set("maxUsers")} placeholder="Unlimited" />
            </div>
            <div>
              <label className="form-label">Patients</label>
              <input type="number" min="1" className="form-input" value={form.maxPatients} onChange={set("maxPatients")} placeholder="Unlimited" />
            </div>
          </div>
          <div className="space-y-2">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.allFeatures} onChange={(e) => setForm({ ...form, allFeatures: e.target.checked })} />
              All features
            </label>
            {!form.allFeatures && (
              <div className="grid grid-cols-1 gap-1.5 rounded-lg border border-slate-200 p-3 sm:grid-cols-2 dark:border-slate-800">
                <p className="text-xs text-slate-500 sm:col-span-2">Patients, appointments, prescriptions and billing are always included. Tick the extras:</p>
                {FEATURES.map((f) => (
                  <label key={f.key} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={form.features.includes(f.key)}
                      onChange={(e) => setForm({ ...form, features: e.target.checked ? [...form.features, f.key] : form.features.filter((x) => x !== f.key) })}
                    />
                    {f.label}
                  </label>
                ))}
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" checked={form.isTrial} onChange={(e) => setForm({ ...form, isTrial: e.target.checked })} /> Free trial</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} /> Offered (untick to stop selling it)</label>
            <label className="flex items-center gap-2">Order <input type="number" min="0" className="form-input w-20" value={form.sortOrder} onChange={set("sortOrder")} /></label>
          </div>
          <div className="flex justify-end">
            <button type="submit" className="btn-primary" disabled={busy}><Save size={15} /> {busy ? "Saving..." : "Save package"}</button>
          </div>
        </form>
      )}

      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400 dark:border-slate-800">
              <th className="px-4 py-3">Package</th>
              <th className="px-4 py-3 text-right">Price</th>
              <th className="px-4 py-3">Duration</th>
              <th className="px-4 py-3">Chambers / users / patients</th>
              <th className="px-4 py-3">Features</th>
              <th className="px-4 py-3 text-right">Clinics</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {packages.length === 0 && <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-400">No packages yet. Create the ones you sell, such as a free trial and a yearly plan.</td></tr>}
            {packages.map((p) => (
              <tr key={p.id} className={`border-b border-slate-50 dark:border-slate-900 ${p.isActive ? "" : "opacity-60"}`}>
                <td className="px-4 py-3">
                  <div className="font-medium text-slate-800 dark:text-slate-100">
                    {p.name}
                    {p.isTrial && <span className="badge badge-info ml-2">Trial</span>}
                    {!p.isActive && <span className="badge badge-neutral ml-2">Not offered</span>}
                  </div>
                  {p.description && <div className="text-xs text-slate-400">{p.description}</div>}
                </td>
                <td className="px-4 py-3 text-right">{taka(p.price)}</td>
                <td className="px-4 py-3">{durationLabel(p)}</td>
                <td className="px-4 py-3">{limitText(p.maxChambers)} / {limitText(p.maxUsers)} / {limitText(p.maxPatients)}</td>
                <td className="px-4 py-3 text-xs">{p.allFeatures ? "All" : p.features.map((k) => FEATURES.find((f) => f.key === k)?.label ?? k).join(", ") || "Core only"}</td>
                <td className="px-4 py-3 text-right">{p.clinics}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right">
                  {p.legacyClinics > 0 && p.isActive && (
                    <button className="btn-secondary btn-sm mr-1" disabled={busy} onClick={() => moveLegacy(p)} title="Clinics still on their terms from before packages">
                      Put {p.legacyClinics} existing clinic{p.legacyClinics === 1 ? "" : "s"} on it
                    </button>
                  )}
                  <button className="btn-ghost btn-icon btn-sm" onClick={() => edit(p)} aria-label="Edit"><Pencil size={14} /></button>
                  <button className="btn-ghost btn-icon btn-sm text-red-600" onClick={() => remove(p)} aria-label="Delete"><Trash2 size={14} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-slate-500">
        Grace days after a subscription ends, invoice details and how clinics pay are in <a href="/superadmin/settings" className="text-primary-700 hover:underline">Settings</a>.
      </p>
    </div>
  );
}
