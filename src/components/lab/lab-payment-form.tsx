"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Wallet } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { PAY_METHODS } from "./lab-case-row";

export type UnpaidCase = { id: number; caseNo: number; label: string; sentLabel: string; due: number };

/**
 * Pay a lab: one case, or many at once. Ticked cases are paid first; whatever is left pays the
 * oldest unpaid cases, and anything beyond what is owed stays as credit for the next work.
 */
export function LabPaymentForm({
  vendorId,
  vendorName,
  due,
  credit,
  cases = [],
  fixedCaseIds,
  chambers,
  defaultChamberId,
  today,
}: {
  vendorId: number;
  vendorName: string;
  due: number;
  credit: number;
  cases?: UnpaidCase[];
  fixedCaseIds?: number[];
  chambers: { id: number; name: string }[];
  defaultChamberId: number | null;
  today: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<number[]>([]);
  const [f, setF] = useState({ amount: "", date: today, method: "Cash", reference: "", note: "", chamberId: defaultChamberId ? String(defaultChamberId) : "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((s) => ({ ...s, [k]: e.target.value }));
  const pickedDue = useMemo(() => cases.filter((c) => picked.includes(c.id)).reduce((s, c) => s + c.due, 0), [cases, picked]);
  const amount = Number(f.amount) || 0;

  // How the amount will be applied, to show before saving
  const preview = useMemo(() => {
    if (amount <= 0 || fixedCaseIds) return null;
    const order = [...cases.filter((c) => picked.includes(c.id)), ...cases.filter((c) => !picked.includes(c.id))];
    let left = amount;
    let full = 0;
    let part: UnpaidCase | null = null;
    for (const c of order) {
      if (left <= 0) break;
      if (left >= c.due) {
        full++;
        left -= c.due;
      } else {
        part = c;
        left = 0;
      }
    }
    return { full, part, extra: Math.round(left * 100) / 100 };
  }, [amount, cases, picked, fixedCaseIds]);

  const toggle = (id: number) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    const res = await fetch("/api/lab-payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        vendorId,
        date: f.date,
        amount,
        method: f.method,
        reference: f.reference,
        note: f.note,
        chamberId: f.chamberId ? Number(f.chamberId) : null,
        caseIds: fixedCaseIds ?? cases.filter((c) => picked.includes(c.id)).map((c) => c.id),
      }),
    });
    setSaving(false);
    if (!res.ok) return setError((await res.json().catch(() => null))?.error || "Could not save the payment");
    setOpen(false);
    setPicked([]);
    setF((s) => ({ ...s, amount: "", reference: "", note: "" }));
    router.refresh();
  };

  if (!open) {
    return (
      <button type="button" className="btn-primary btn-sm" onClick={() => { setF((s) => ({ ...s, amount: due > 0 ? String(due) : "" })); setOpen(true); }}>
        <Wallet size={14} /> Pay {vendorName}
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="card space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-semibold text-slate-900 dark:text-slate-100">Pay {vendorName}</h3>
        <p className="text-[12px] text-slate-500">
          Owed {formatCurrency(due)}
          {credit > 0 && <> · credit {formatCurrency(credit)} (goes to the next work)</>}
        </p>
      </div>

      {cases.length > 0 && !fixedCaseIds && (
        <div>
          <p className="form-label">Pay these first <span className="font-normal text-slate-400">(optional: untick all to pay the oldest first)</span></p>
          <div className="max-h-56 overflow-y-auto rounded-md border border-slate-200 dark:border-slate-700">
            {cases.map((c) => (
              <label key={c.id} className="flex cursor-pointer items-center gap-2 border-b border-slate-100 px-3 py-1.5 text-sm last:border-0 dark:border-slate-800">
                <input type="checkbox" checked={picked.includes(c.id)} onChange={() => toggle(c.id)} />
                <span className="font-mono text-[11px] text-slate-500">LAB-{c.caseNo}</span>
                <span className="flex-1 truncate">{c.label}</span>
                <span className="text-[11px] text-slate-400">{c.sentLabel}</span>
                <span className="w-24 text-right">{formatCurrency(c.due)}</span>
              </label>
            ))}
          </div>
          {picked.length > 0 && (
            <button type="button" className="mt-1 text-[12px] text-primary-700 hover:underline dark:text-primary-300" onClick={() => setF((s) => ({ ...s, amount: String(pickedDue) }))}>
              Amount = ticked cases ({formatCurrency(pickedDue)})
            </button>
          )}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label className="form-label" htmlFor="lp-amount">Amount (৳) *</label>
          <input id="lp-amount" type="number" min="1" step="1" value={f.amount} onChange={set("amount")} className="form-input" required autoFocus />
        </div>
        <div>
          <label className="form-label" htmlFor="lp-date">Paid on *</label>
          <input id="lp-date" type="date" value={f.date} max={today} onChange={set("date")} className="form-input" required />
        </div>
        <div>
          <label className="form-label" htmlFor="lp-method">Paid by</label>
          <select id="lp-method" value={f.method} onChange={set("method")} className="form-input">
            {PAY_METHODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        <div>
          <label className="form-label" htmlFor="lp-ref">Reference</label>
          <input id="lp-ref" value={f.reference} onChange={set("reference")} className="form-input" placeholder="bKash TrxID, cheque no..." />
        </div>
        {chambers.length > 1 && (
          <div>
            <label className="form-label" htmlFor="lp-chamber">Paid from</label>
            <select id="lp-chamber" value={f.chamberId} onChange={set("chamberId")} className="form-input">
              <option value="">Clinic</option>
              {chambers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        )}
        <div className={chambers.length > 1 ? "" : "sm:col-span-2"}>
          <label className="form-label" htmlFor="lp-note">Note</label>
          <input id="lp-note" value={f.note} onChange={set("note")} className="form-input" placeholder="Optional" />
        </div>
      </div>

      {preview && (
        <p className="text-[12px] text-slate-600 dark:text-slate-300">
          {preview.full > 0 && `Pays ${preview.full} case${preview.full === 1 ? "" : "s"} in full`}
          {preview.part && `${preview.full > 0 ? ", and " : "Pays "}part of LAB-${preview.part.caseNo}`}
          {preview.extra > 0 && `${preview.full > 0 || preview.part ? "; " : ""}${formatCurrency(preview.extra)} stays as credit for the next work`}
          .
        </p>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" className="btn-primary" disabled={saving || amount <= 0}>{saving ? "Saving..." : `Pay ${amount > 0 ? formatCurrency(amount) : ""}`}</button>
        <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}

/** Reverse a payment entered by mistake (admins). */
export function ReversePaymentButton({ id }: { id: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    const res = await fetch(`/api/lab-payments/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reason }) });
    setBusy(false);
    if (!res.ok) return setError((await res.json().catch(() => null))?.error || "Could not reverse it");
    setOpen(false);
    router.refresh();
  };
  if (!open) return <button type="button" className="btn-ghost btn-sm text-red-600" onClick={() => setOpen(true)}>Reverse</button>;
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <span className="inline-flex gap-1">
        <input value={reason} onChange={(e) => setReason(e.target.value)} className="form-input h-8 w-44 text-xs" placeholder="Why (entered twice...)" autoFocus />
        <button type="button" className="btn-danger btn-sm" disabled={busy || reason.trim().length < 3} onClick={go}>Reverse</button>
        <button type="button" className="btn-ghost btn-sm" onClick={() => setOpen(false)}>Back</button>
      </span>
      {error && <span className="text-[11px] text-red-600">{error}</span>}
    </span>
  );
}
