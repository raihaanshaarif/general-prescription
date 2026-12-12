"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { LAB_WORK_TYPES } from "@/lib/lab-cases";
import { formatCurrency } from "@/lib/utils";
import { PAY_METHODS } from "./lab-case-row";

export type LabVendorOption = { id: number; name: string; isActive: boolean; prices: { work: string; price: number }[] };

/** How many units the teeth field names: "36" is 1, "14, 15, 16" is 3, "11-13" is 3. */
export function countUnits(teeth: string) {
  let n = 0;
  for (const part of teeth.split(/[,;\s]+/).filter(Boolean)) {
    const range = part.match(/^(\d{2})-(\d{2})$/);
    if (range && Number(range[1][0]) === Number(range[2][0])) n += Math.abs(Number(range[2]) - Number(range[1])) + 1;
    else n += 1;
  }
  return Math.max(1, n);
}

type Patient = { id: number; patientNo: number; name: string; phone?: string | null };
export type LabCaseFormValues = {
  id?: number;
  patient: Patient | null;
  doctorId: string;
  appointmentId: number | null;
  vendorId: string;
  work: string;
  teeth: string;
  shade: string;
  cost: string;
  sentDate: string;
  dueDate: string;
  instructions: string;
};

/** Add or correct a lab case. The patient is fixed once the case exists. */
export function LabCaseForm({ initial, vendors: initialVendors, canAddLab, canPay }: { initial: LabCaseFormValues; vendors: LabVendorOption[]; canAddLab: boolean; canPay: boolean }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [vendors, setVendors] = useState(initialVendors);
  const [costTouched, setCostTouched] = useState(!!initial.id);
  const [pay, setPay] = useState({ amount: "", method: "Cash" });
  const [newLab, setNewLab] = useState<string | null>(null);
  const [doctors, setDoctors] = useState<{ id: number; firstName: string; lastName: string }[]>([]);
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<Patient[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const set = (k: keyof LabCaseFormValues, value: any) => setV((s) => ({ ...s, [k]: value }));

  useEffect(() => {
    fetch("/api/users?type=doctor&chamber=active")
      .then((r) => r.json())
      .then((rows) => {
        const list = Array.isArray(rows) ? rows : [];
        setDoctors(list);
        if (list.length === 1) setV((s) => (s.doctorId ? s : { ...s, doctorId: String(list[0].id) }));
      })
      .catch(() => setDoctors([]));
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (!q) return setMatches([]);
    const t = setTimeout(() => {
      fetch(`/api/patients?q=${encodeURIComponent(q)}&take=8`)
        .then((r) => r.json())
        .then((rows) => setMatches(Array.isArray(rows) ? rows : []))
        .catch(() => setMatches([]));
    }, 250);
    return () => clearTimeout(t);
  }, [query]);

  const vendor = vendors.find((x) => String(x.id) === v.vendorId);
  const listPrice = vendor?.prices.find((p) => p.work.toLowerCase() === v.work.trim().toLowerCase());
  const units = countUnits(v.teeth);
  const works = useMemo(() => Array.from(new Set([...(vendor?.prices.map((p) => p.work) ?? []), ...LAB_WORK_TYPES])), [vendor]);

  // The lab's price for this work, per tooth, fills in the cost until it is typed over
  useEffect(() => {
    if (!costTouched && listPrice) setV((s) => ({ ...s, cost: String(listPrice.price * units) }));
  }, [listPrice, units, costTouched]);

  const addLab = async () => {
    const name = (newLab ?? "").trim();
    if (!name) return;
    const res = await fetch("/api/lab-vendors", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
    const data = await res.json().catch(() => null);
    if (!res.ok) return setError(data?.error || "Could not add the lab");
    setVendors((list) => [...list, { id: data.id, name: data.name, isActive: true, prices: [] }].sort((a, b) => a.name.localeCompare(b.name)));
    set("vendorId", String(data.id));
    setNewLab(null);
    setError("");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!v.patient) return setError("Pick the patient");
    setSaving(true);
    setError("");
    const res = await fetch(v.id ? `/api/lab-cases/${v.id}` : "/api/lab-cases", {
      method: v.id ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        patientId: v.patient.id,
        doctorId: Number(v.doctorId),
        appointmentId: v.appointmentId,
        vendorId: Number(v.vendorId),
        work: v.work,
        teeth: v.teeth,
        shade: v.shade,
        cost: v.cost || 0,
        sentDate: v.sentDate,
        dueDate: v.dueDate,
        instructions: v.instructions,
        ...(!v.id && Number(pay.amount) > 0 && { payNow: { amount: Number(pay.amount), method: pay.method } }),
      }),
    });
    setSaving(false);
    const data = await res.json().catch(() => null);
    if (!res.ok) return setError(data?.error || "Could not save");
    // On to the case, where the lab slip can be printed
    router.push(`/dashboard/lab-work/${v.id ?? data.id}`);
    router.refresh();
  };

  return (
    <form onSubmit={submit} className="card max-w-3xl space-y-4">
      <div>
        <label className="form-label">Patient *</label>
        {v.patient ? (
          <div className="flex items-center gap-3 rounded-md border border-slate-200 px-3 py-2 dark:border-slate-700">
            <span className="font-medium text-slate-900 dark:text-slate-100">{v.patient.name}</span>
            <span className="font-mono text-[11px] text-slate-400">PIDN-{v.patient.patientNo}</span>
            {v.patient.phone && <span className="text-[12px] text-slate-500">{v.patient.phone}</span>}
            {!v.id && (
              <button type="button" className="btn-ghost btn-sm ml-auto" onClick={() => set("patient", null)}>
                Change
              </button>
            )}
          </div>
        ) : (
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden />
            <input value={query} onChange={(e) => setQuery(e.target.value)} className="form-input pl-9" placeholder="Name, phone or PIDN" autoFocus aria-label="Find the patient" />
            {matches.length > 0 && (
              <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-md border border-slate-200 bg-white shadow-elevated dark:border-slate-700 dark:bg-slate-900">
                {matches.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-primary-50 dark:hover:bg-slate-800"
                      onClick={() => {
                        set("patient", p);
                        setQuery("");
                      }}
                    >
                      <span>{p.name}</span>
                      <span className="text-[12px] text-slate-500">PIDN-{p.patientNo}{p.phone ? ` · ${p.phone}` : ""}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="form-label" htmlFor="lc-work">Work *</label>
          <input id="lc-work" list="lc-work-types" value={v.work} onChange={(e) => set("work", e.target.value)} className="form-input" placeholder="e.g. Zirconia crown" required />
          <datalist id="lc-work-types">{works.map((w) => <option key={w} value={w} />)}</datalist>
        </div>
        <div>
          <label className="form-label" htmlFor="lc-teeth">Teeth</label>
          <input id="lc-teeth" value={v.teeth} onChange={(e) => set("teeth", e.target.value)} className="form-input" placeholder="e.g. 36 or 14, 15, 16" />
        </div>
        <div>
          <label className="form-label" htmlFor="lc-lab">Lab *</label>
          {newLab !== null ? (
            <div className="flex gap-2">
              <input id="lc-lab" value={newLab} onChange={(e) => setNewLab(e.target.value)} className="form-input" placeholder="New lab's name" autoFocus
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addLab(); } }} />
              <button type="button" className="btn-secondary btn-sm" onClick={addLab}>Add</button>
              <button type="button" className="btn-ghost btn-sm" onClick={() => setNewLab(null)}>Back</button>
            </div>
          ) : (
            <select id="lc-lab" value={v.vendorId} onChange={(e) => (e.target.value === "__new" ? setNewLab("") : set("vendorId", e.target.value))} className="form-input" required>
              <option value="">Select lab</option>
              {vendors.filter((x) => x.isActive || String(x.id) === v.vendorId).map((x) => (
                <option key={x.id} value={x.id}>{x.name}</option>
              ))}
              {canAddLab && <option value="__new">+ Add a new lab...</option>}
            </select>
          )}
        </div>
        <div>
          <label className="form-label" htmlFor="lc-doctor">Doctor *</label>
          <select id="lc-doctor" value={v.doctorId} onChange={(e) => set("doctorId", e.target.value)} className="form-input" required>
            <option value="">Select doctor</option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>{`${d.firstName} ${d.lastName}`.trim()}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="form-label" htmlFor="lc-shade">Shade</label>
          <input id="lc-shade" value={v.shade} onChange={(e) => set("shade", e.target.value)} className="form-input" placeholder="e.g. A2" />
        </div>
        <div>
          <label className="form-label" htmlFor="lc-cost">Lab cost (৳)</label>
          <input id="lc-cost" type="number" min="0" step="1" value={v.cost} onChange={(e) => { setCostTouched(true); set("cost", e.target.value); }} className="form-input" placeholder="0" />
          {listPrice && (
            <p className="mt-1 text-[11px] text-slate-500">
              {vendor?.name}: {formatCurrency(listPrice.price)} per tooth{units > 1 ? ` × ${units} = ${formatCurrency(listPrice.price * units)}` : ""}
              {costTouched && Number(v.cost) !== listPrice.price * units && (
                <button type="button" className="ml-1 text-primary-700 hover:underline dark:text-primary-300" onClick={() => { setCostTouched(false); set("cost", String(listPrice.price * units)); }}>
                  use it
                </button>
              )}
            </p>
          )}
        </div>
        <div>
          <label className="form-label" htmlFor="lc-sent">Sent on *</label>
          <input id="lc-sent" type="date" value={v.sentDate} onChange={(e) => set("sentDate", e.target.value)} className="form-input" required />
        </div>
        <div>
          <label className="form-label" htmlFor="lc-due">Due back</label>
          <input id="lc-due" type="date" value={v.dueDate} min={v.sentDate} onChange={(e) => set("dueDate", e.target.value)} className="form-input" />
        </div>
      </div>
      <div>
        <label className="form-label" htmlFor="lc-notes">Instructions to the lab</label>
        <textarea id="lc-notes" rows={3} value={v.instructions} onChange={(e) => set("instructions", e.target.value)} className="form-input" placeholder="Margins, contacts, material, anything the technician should know" />
      </div>

      {!v.id && canPay && Number(v.cost) > 0 && (
        <div className="rounded-md border border-slate-200 p-3 dark:border-slate-700">
          <p className="form-label">Pay the lab now? <span className="font-normal text-slate-400">(optional: pay part, all, or nothing and pay later)</span></p>
          <div className="flex flex-wrap items-center gap-2">
            <input type="number" min="0" step="1" value={pay.amount} onChange={(e) => setPay((p) => ({ ...p, amount: e.target.value }))} className="form-input w-36" placeholder="Amount" aria-label="Amount paid now" />
            <select value={pay.method} onChange={(e) => setPay((p) => ({ ...p, method: e.target.value }))} className="form-input w-auto" aria-label="Paid by">
              {PAY_METHODS.map(([val, label]) => <option key={val} value={val}>{label}</option>)}
            </select>
            <button type="button" className="btn-ghost btn-sm" onClick={() => setPay((p) => ({ ...p, amount: v.cost }))}>Full {formatCurrency(Number(v.cost))}</button>
          </div>
          {Number(pay.amount) > 0 && Number(pay.amount) < Number(v.cost) && (
            <p className="mt-1 text-[11px] text-slate-500">{formatCurrency(Number(v.cost) - Number(pay.amount))} stays due to the lab.</p>
          )}
        </div>
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={saving} className="btn-primary">{saving ? "Saving..." : v.id ? "Save changes" : "Send to lab"}</button>
        <button type="button" className="btn-ghost" onClick={() => router.back()}>Cancel</button>
      </div>
    </form>
  );
}
