"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Megaphone, Pencil, Plus, Trash2, X } from "lucide-react";

type Ann = { id: number; title: string; body: string | null; level: string; licenseIds: number[]; startsAt: string; endsAt: string | null };
type Form = { id?: number; title: string; body: string; level: string; licenseIds: number[]; startsAt: string; endsAt: string };
const local = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "");
const blank = (): Form => ({ title: "", body: "", level: "info", licenseIds: [], startsAt: local(new Date().toISOString()), endsAt: "" });

/** Messages shown at the top of clinics' screens: maintenance, new features, reminders. */
export default function AnnouncementsPage() {
  const { data: session } = useSession();
  const router = useRouter();
  const user = session?.user as { userType?: string } | undefined;
  const [items, setItems] = useState<Ann[] | null>(null);
  const [clinics, setClinics] = useState<{ id: number; clinicName: string }[]>([]);
  const [form, setForm] = useState<Form | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const [a, c] = await Promise.all([fetch("/api/superadmin/announcements"), fetch("/api/superadmin/licenses")]);
    if (a.ok) setItems(await a.json());
    if (c.ok) setClinics((await c.json()).map((x: { id: number; clinicName: string }) => ({ id: x.id, clinicName: x.clinicName })));
  }, []);
  useEffect(() => {
    if (!user) return;
    if (user.userType !== "superadmin") return router.push("/dashboard");
    load();
  }, [user, router, load]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    const res = await fetch(form.id ? `/api/superadmin/announcements/${form.id}` : "/api/superadmin/announcements", {
      method: form.id ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: form.title,
        body: form.body || null,
        level: form.level,
        licenseIds: form.licenseIds,
        startsAt: new Date(form.startsAt).toISOString(),
        endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : null,
      }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return setError(d.error || "Could not save");
    setForm(null);
    setError("");
    load();
  };
  const remove = async (a: Ann) => {
    if (!window.confirm(`Delete "${a.title}"?`)) return;
    await fetch(`/api/superadmin/announcements/${a.id}`, { method: "DELETE" });
    load();
  };

  if (!items) return <div className="py-20 text-center text-slate-400">Loading...</div>;
  const now = Date.now();
  const state = (a: Ann) => (Date.parse(a.startsAt) > now ? "Scheduled" : a.endsAt && Date.parse(a.endsAt) <= now ? "Ended" : "Showing");
  const name = (id: number) => clinics.find((c) => c.id === id)?.clinicName ?? `#${id}`;

  return (
    <div className="w-full space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-600"><Megaphone size={20} className="text-white" /></div>
          <div>
            <h1 className="page-title">Announcements</h1>
            <p className="text-sm text-slate-400">Shown at the top of every screen of the clinics you choose</p>
          </div>
        </div>
        {!form && <button className="btn-primary" onClick={() => setForm(blank())}><Plus size={15} /> New announcement</button>}
      </div>

      {form && (
        <form onSubmit={save} className="card space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">{form.id ? "Edit announcement" : "New announcement"}</h3>
            <button type="button" onClick={() => setForm(null)} aria-label="Close"><X size={16} className="text-slate-400" /></button>
          </div>
          <div><label className="form-label">Title *</label><input className="form-input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Maintenance tonight 2–3am" required /></div>
          <div><label className="form-label">Details</label><textarea className="form-input" rows={2} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div>
              <label className="form-label">Style</label>
              <select className="form-input" value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })}>
                <option value="info">Information (blue)</option>
                <option value="warning">Important (amber)</option>
              </select>
            </div>
            <div><label className="form-label">Show from</label><input type="datetime-local" className="form-input" value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} /></div>
            <div><label className="form-label">Until (empty: until deleted)</label><input type="datetime-local" className="form-input" value={form.endsAt} onChange={(e) => setForm({ ...form, endsAt: e.target.value })} /></div>
          </div>
          <div>
            <label className="form-label">Clinics</label>
            <label className="mb-1 flex items-center gap-2 text-sm"><input type="checkbox" checked={form.licenseIds.length === 0} onChange={() => setForm({ ...form, licenseIds: [] })} /> All clinics</label>
            <div className="grid max-h-40 grid-cols-1 gap-1 overflow-y-auto rounded border border-slate-200 p-2 sm:grid-cols-2 dark:border-slate-800">
              {clinics.map((c) => (
                <label key={c.id} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={form.licenseIds.includes(c.id)} onChange={(e) => setForm({ ...form, licenseIds: e.target.checked ? [...form.licenseIds, c.id] : form.licenseIds.filter((x) => x !== c.id) })} />
                  {c.clinicName}
                </label>
              ))}
            </div>
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex justify-end"><button className="btn-primary">Save</button></div>
        </form>
      )}

      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <tbody>
            {items.length === 0 && <tr><td className="px-4 py-8 text-center text-slate-400">No announcements yet</td></tr>}
            {items.map((a) => (
              <tr key={a.id} className="border-b border-slate-50 dark:border-slate-900">
                <td className="px-4 py-2">
                  <div className="font-medium">{a.title} <span className={`badge ml-2 ${a.level === "warning" ? "badge-warning" : "badge-info"}`}>{a.level === "warning" ? "Important" : "Info"}</span></div>
                  {a.body && <div className="text-[12px] text-slate-500">{a.body}</div>}
                  <div className="text-[11px] text-slate-400">{a.licenseIds.length ? a.licenseIds.map(name).join(", ") : "All clinics"}</div>
                </td>
                <td className="whitespace-nowrap px-4 py-2 text-[12px] text-slate-500">
                  {new Date(a.startsAt).toLocaleString("en-GB")}{a.endsAt ? ` – ${new Date(a.endsAt).toLocaleString("en-GB")}` : ""}
                  <div><span className={`badge ${state(a) === "Showing" ? "badge-completed" : "badge-neutral"}`}>{state(a)}</span></div>
                </td>
                <td className="whitespace-nowrap px-4 py-2 text-right">
                  <button className="btn-ghost btn-icon btn-sm" aria-label="Edit" onClick={() => setForm({ id: a.id, title: a.title, body: a.body ?? "", level: a.level, licenseIds: a.licenseIds, startsAt: local(a.startsAt), endsAt: local(a.endsAt) })}><Pencil size={14} /></button>
                  <button className="btn-ghost btn-icon btn-sm text-red-600" aria-label="Delete" onClick={() => remove(a)}><Trash2 size={14} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
