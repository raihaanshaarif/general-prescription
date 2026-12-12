"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { LAB_WORK_TYPES } from "@/lib/lab-cases";

type Vendor = { id?: number; name: string; contactPerson: string; phone: string; address: string; notes: string; isActive: boolean };
const blank: Vendor = { name: "", contactPerson: "", phone: "", address: "", notes: "", isActive: true };

/** Add a lab, or change one's details. */
export function LabVendorForm({ initial, onDone }: { initial?: Vendor; onDone?: () => void }) {
  const router = useRouter();
  const [open, setOpen] = useState(!!initial);
  const [v, setV] = useState<Vendor>(initial ?? blank);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const set = (k: keyof Vendor) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV((s) => ({ ...s, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    const res = await fetch(v.id ? `/api/lab-vendors/${v.id}` : "/api/lab-vendors", {
      method: v.id ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(v),
    });
    setSaving(false);
    if (!res.ok) return setError((await res.json().catch(() => null))?.error || "Could not save");
    if (!v.id) {
      setV(blank);
      setOpen(false);
    }
    onDone?.();
    router.refresh();
  };

  if (!open) {
    return (
      <button type="button" className="btn-primary btn-sm" onClick={() => setOpen(true)}>
        <Plus size={14} /> Add a lab
      </button>
    );
  }
  return (
    <form onSubmit={submit} className="card space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="form-label" htmlFor="lv-name">Lab name *</label>
          <input id="lv-name" value={v.name} onChange={set("name")} className="form-input" required autoFocus={!v.id} />
        </div>
        <div>
          <label className="form-label" htmlFor="lv-contact">Contact person</label>
          <input id="lv-contact" value={v.contactPerson} onChange={set("contactPerson")} className="form-input" />
        </div>
        <div>
          <label className="form-label" htmlFor="lv-phone">Phone</label>
          <input id="lv-phone" value={v.phone} onChange={set("phone")} className="form-input" />
        </div>
        <div>
          <label className="form-label" htmlFor="lv-address">Address</label>
          <input id="lv-address" value={v.address} onChange={set("address")} className="form-input" />
        </div>
        <div className="sm:col-span-2">
          <label className="form-label" htmlFor="lv-notes">Notes</label>
          <textarea id="lv-notes" rows={2} value={v.notes} onChange={set("notes")} className="form-input" placeholder="Pickup days, bKash number, who to call about remakes..." />
        </div>
        {v.id && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={v.isActive} onChange={(e) => setV((s) => ({ ...s, isActive: e.target.checked }))} />
            In use (untick to stop offering it for new work; its cases and dues stay)
          </label>
        )}
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" className="btn-primary" disabled={saving}>{saving ? "Saving..." : v.id ? "Save" : "Add lab"}</button>
        {!v.id && <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Cancel</button>}
      </div>
    </form>
  );
}

/** A lab's usual prices, per tooth. They fill in the cost when work is sent; admins keep them. */
export function LabPriceList({ vendorId, prices, canEdit }: { vendorId: number; prices: { work: string; price: number }[]; canEdit: boolean }) {
  const router = useRouter();
  const [rows, setRows] = useState(prices.map((p) => ({ work: p.work, price: String(p.price) })));
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const save = async () => {
    setSaving(true);
    setError("");
    const clean = rows.filter((r) => r.work.trim());
    const res = await fetch(`/api/lab-vendors/${vendorId}/prices`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prices: clean.map((r) => ({ work: r.work.trim(), price: Number(r.price) || 0 })) }),
    });
    setSaving(false);
    if (!res.ok) return setError((await res.json().catch(() => null))?.error || "Could not save");
    setEditing(false);
    router.refresh();
  };

  if (!editing) {
    return (
      <div className="space-y-2">
        {prices.length === 0 ? (
          <p className="text-sm text-slate-400">No prices yet{canEdit ? ". Add them and the cost fills itself in when you send work." : "."}</p>
        ) : (
          <table className="w-full text-sm">
            <tbody>
              {prices.map((p) => (
                <tr key={p.work} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                  <td className="py-1">{p.work}</td>
                  <td className="py-1 text-right">৳{p.price.toLocaleString("en-IN")} <span className="text-[11px] text-slate-400">per tooth</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {canEdit && <button type="button" className="btn-secondary btn-sm" onClick={() => setEditing(true)}>Edit prices</button>}
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <datalist id="lp-works">{LAB_WORK_TYPES.map((w) => <option key={w} value={w} />)}</datalist>
      {rows.map((r, i) => (
        <div key={i} className="flex gap-2">
          <input list="lp-works" value={r.work} onChange={(e) => setRows((x) => x.map((y, j) => (j === i ? { ...y, work: e.target.value } : y)))} className="form-input flex-1" placeholder="Work, e.g. Zirconia crown" aria-label="Work" />
          <input type="number" min="0" step="1" value={r.price} onChange={(e) => setRows((x) => x.map((y, j) => (j === i ? { ...y, price: e.target.value } : y)))} className="form-input w-28" placeholder="৳ per tooth" aria-label="Price per tooth" />
          <button type="button" className="btn-ghost btn-icon" aria-label="Remove" onClick={() => setRows((x) => x.filter((_, j) => j !== i))}><Trash2 size={14} /></button>
        </div>
      ))}
      <button type="button" className="btn-ghost btn-sm" onClick={() => setRows((x) => [...x, { work: "", price: "" }])}><Plus size={13} /> Add a price</button>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button type="button" className="btn-primary btn-sm" disabled={saving} onClick={save}>{saving ? "Saving..." : "Save prices"}</button>
        <button type="button" className="btn-ghost btn-sm" onClick={() => { setRows(prices.map((p) => ({ work: p.work, price: String(p.price) }))); setEditing(false); }}>Cancel</button>
      </div>
    </div>
  );
}
