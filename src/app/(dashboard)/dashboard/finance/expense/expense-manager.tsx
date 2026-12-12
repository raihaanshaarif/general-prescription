"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { PagedBody } from "@/components/pagination";

export interface ExpenseRow {
  id: number;
  date: string;
  dateLabel: string;
  category: string;
  description: string;
  amount: number;
  paymentMethod: string;
  methodLabel: string;
  paidTo: string;
  reference: string;
  chamberId: number | null;
  chamberName: string;
  createdByName: string;
  canEdit: boolean;
  /** Set for rows that come from elsewhere (lab payments): where to see or change them */
  href?: string;
  key?: string;
}

const METHODS = [
  { value: "Cash", label: "Cash" },
  { value: "Card", label: "Card" },
  { value: "MobileBanking", label: "Mobile Banking" },
  { value: "Bank", label: "Bank transfer" },
  { value: "Check", label: "Cheque" },
];

type Form = {
  date: string;
  category: string;
  description: string;
  amount: string;
  paymentMethod: string;
  paidTo: string;
  reference: string;
  chamberId: string;
};

/** Add, edit and delete expenses, and the list of expenses in the chosen range. */
export function ExpenseManager({
  rows,
  chambers,
  defaultChamberId,
  categories,
  today,
}: {
  rows: ExpenseRow[];
  chambers: { id: number; name: string }[];
  defaultChamberId: number | null;
  categories: string[];
  today: string;
}) {
  const router = useRouter();
  const blank = (): Form => ({
    date: today,
    category: "",
    description: "",
    amount: "",
    paymentMethod: "Cash",
    paidTo: "",
    reference: "",
    chamberId: defaultChamberId ? String(defaultChamberId) : "",
  });
  const [form, setForm] = useState<Form | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const open = (row?: ExpenseRow) => {
    setError("");
    setEditingId(row?.id ?? null);
    setForm(
      row
        ? {
            date: row.date,
            category: row.category,
            description: row.description,
            amount: String(row.amount),
            paymentMethod: row.paymentMethod,
            paidTo: row.paidTo,
            reference: row.reference,
            chamberId: row.chamberId ? String(row.chamberId) : "",
          }
        : blank(),
    );
  };
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => (f ? { ...f, [k]: e.target.value } : f));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setError("");
    const res = await fetch(editingId ? `/api/expenses/${editingId}` : "/api/expenses", {
      method: editingId ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, chamberId: form.chamberId ? Number(form.chamberId) : null }),
    });
    setSaving(false);
    if (!res.ok) {
      setError((await res.json().catch(() => null))?.error || "Could not save the expense");
      return;
    }
    setForm(null);
    setEditingId(null);
    router.refresh();
  };

  const remove = async (row: ExpenseRow) => {
    if (!window.confirm(`Delete the expense "${row.description}" of ${formatCurrency(row.amount)}?`)) return;
    const res = await fetch(`/api/expenses/${row.id}`, { method: "DELETE" });
    if (!res.ok) {
      setError((await res.json().catch(() => null))?.error || "Could not delete the expense");
      return;
    }
    router.refresh();
  };

  return (
    <div className="space-y-4">
      {form ? (
        <form onSubmit={save} className="card no-print space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{editingId ? "Edit expense" : "Add expense"}</h2>
            <button type="button" className="btn-ghost btn-icon btn-sm" onClick={() => setForm(null)} aria-label="Close">
              <X size={16} />
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="form-label" htmlFor="ex-date">Date</label>
              <input id="ex-date" type="date" className="form-input" value={form.date} max={today} onChange={set("date")} required />
            </div>
            <div>
              <label className="form-label" htmlFor="ex-category">Category</label>
              <input id="ex-category" list="ex-categories" className="form-input" value={form.category} onChange={set("category")} placeholder="Rent, salary..." required />
              <datalist id="ex-categories">
                {categories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="form-label" htmlFor="ex-amount">Amount (BDT)</label>
              <input id="ex-amount" type="number" min="0.01" step="0.01" className="form-input" value={form.amount} onChange={set("amount")} required />
            </div>
            <div className="sm:col-span-3">
              <label className="form-label" htmlFor="ex-description">Description</label>
              <input id="ex-description" className="form-input" value={form.description} onChange={set("description")} placeholder="What was it for?" required />
            </div>
            <div>
              <label className="form-label" htmlFor="ex-paidto">Paid to</label>
              <input id="ex-paidto" className="form-input" value={form.paidTo} onChange={set("paidTo")} placeholder="Optional" />
            </div>
            <div>
              <label className="form-label" htmlFor="ex-method">Paid by</label>
              <select id="ex-method" className="form-input" value={form.paymentMethod} onChange={set("paymentMethod")}>
                {METHODS.map((m) => (
                  <option key={m.value} value={m.value}>{m.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="form-label" htmlFor="ex-ref">Voucher / reference</label>
              <input id="ex-ref" className="form-input" value={form.reference} onChange={set("reference")} placeholder="Optional" />
            </div>
            {chambers.length > 1 && (
              <div>
                <label className="form-label" htmlFor="ex-chamber">Chamber</label>
                <select id="ex-chamber" className="form-input" value={form.chamberId} onChange={set("chamberId")}>
                  <option value="">Whole clinic</option>
                  {chambers.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary btn-sm" onClick={() => setForm(null)}>Cancel</button>
            <button type="submit" className="btn-primary btn-sm" disabled={saving}>{saving ? "Saving..." : editingId ? "Save changes" : "Add expense"}</button>
          </div>
        </form>
      ) : (
        <div className="no-print flex items-center justify-between">
          {error ? <p className="text-sm text-red-600">{error}</p> : <span />}
          <button type="button" className="btn-primary btn-sm" onClick={() => open()}>
            <Plus size={14} /> Add expense
          </button>
        </div>
      )}

      <div className="card p-0">
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Category</th>
                <th>Description</th>
                <th>Paid by</th>
                <th className="text-right">Amount</th>
                <th className="no-print" />
              </tr>
            </thead>
            <PagedBody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">No expenses in this range</td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.key ?? r.id}>
                    <td className="whitespace-nowrap">{r.dateLabel}</td>
                    <td><span className="badge badge-neutral whitespace-nowrap">{r.category}</span></td>
                    <td>
                      <div>{r.href ? <Link href={r.href} className="hover:underline">{r.description}</Link> : r.description}</div>
                      <div className="text-[11px] text-slate-400">
                        {[r.paidTo && `To ${r.paidTo}`, r.reference && `Ref ${r.reference}`, r.chamberName, r.createdByName && `by ${r.createdByName}`]
                          .filter(Boolean)
                          .join(" • ")}
                      </div>
                    </td>
                    <td className="whitespace-nowrap text-slate-600 dark:text-slate-300">{r.methodLabel}</td>
                    <td className="text-right font-medium text-red-600 dark:text-red-300">{formatCurrency(r.amount)}</td>
                    <td className="no-print whitespace-nowrap text-right">
                      {r.canEdit && (
                        <>
                          <button type="button" className="btn-ghost btn-icon btn-sm" onClick={() => open(r)} aria-label="Edit">
                            <Pencil size={14} />
                          </button>
                          <button type="button" className="btn-ghost btn-icon btn-sm text-red-600" onClick={() => remove(r)} aria-label="Delete">
                            <Trash2 size={14} />
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </PagedBody>
          </table>
        </div>
      </div>
    </div>
  );
}
