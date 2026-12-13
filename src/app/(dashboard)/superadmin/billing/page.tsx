"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { FilePlus, Printer, Receipt, Wallet, X } from "lucide-react";

type Invoice = {
  id: number;
  invoiceNo: number;
  licenseId: number;
  clinicName: string;
  issueDate: string;
  dueDate: string;
  description: string;
  amount: number;
  discount: number;
  total: number;
  paid: number;
  note: string | null;
  voidedAt: string | null;
  voidReason: string | null;
};
type Payment = {
  id: number;
  receiptNo: number;
  licenseId: number;
  clinicName: string;
  date: string;
  amount: number;
  allocated: number;
  method: string;
  reference: string | null;
  note: string | null;
  by: string;
  reversedAt: string | null;
  reverseReason: string | null;
  allocations: { amount: number; invoiceId: number; invoiceNo: number }[];
};
type ClinicBalance = { id: number; clinicName: string; invoiced: number; paid: number; due: number; overdue: number; credit: number };
type Data = {
  summary: { invoiced: number; collected: number; outstanding: number; overdue: number; credit: number };
  aging: { notDue: number; d1_30: number; d31_60: number; d61_90: number; d90: number };
  clinics: ClinicBalance[];
  invoices: Invoice[];
  payments: Payment[];
};

const METHODS = ["Cash", "bKash", "Nagad", "Rocket", "Bank", "Card", "Cheque"];
const taka = (n: number) => `৳${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const inv = (n: number) => `INV-${String(n).padStart(4, "0")}`;
const rcv = (n: number) => `RCV-${String(n).padStart(4, "0")}`;
const today = () => new Date().toLocaleDateString("en-CA");

function invoiceState(i: Invoice) {
  if (i.voidedAt) return { label: "Void", badge: "badge badge-neutral" };
  const due = Math.round((i.total - i.paid) * 100) / 100;
  if (due <= 0) return { label: "Paid", badge: "badge badge-completed" };
  if (new Date(i.dueDate) < new Date()) return { label: "Overdue", badge: "badge badge-danger" };
  return { label: i.paid > 0 ? "Part paid" : "Unpaid", badge: "badge badge-warning" };
}

export default function BillingPageShell() {
  // The clinic filter comes from the address (?clinic=), read on the client
  return (
    <Suspense fallback={<div className="py-20 text-center text-slate-400">Loading...</div>}>
      <BillingPage />
    </Suspense>
  );
}

/** Billing clinics: invoices, payments, what is owed and for how long. Super admin only. */
function BillingPage() {
  const { data: session } = useSession();
  const router = useRouter();
  const params = useSearchParams();
  const user = session?.user as { userType?: string } | undefined;
  const [clinic, setClinic] = useState(params.get("clinic") ?? "");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [data, setData] = useState<Data | null>(null);
  const [mode, setMode] = useState<null | "invoice" | "payment">(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState<"unpaid" | "all">("unpaid");

  const load = useCallback(async () => {
    const q = new URLSearchParams({ ...(clinic && { clinic }), ...(from && { from }), ...(to && { to }) });
    const res = await fetch(`/api/superadmin/billing?${q}`);
    if (res.ok) setData(await res.json());
  }, [clinic, from, to]);
  useEffect(() => {
    if (!user) return;
    if (user.userType !== "superadmin") return router.push("/dashboard");
    load();
  }, [user, router, load]);

  const send = async (url: string, method: string, body: unknown) => {
    setBusy(true);
    const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setNotice({ ok: false, text: d.error || "Something went wrong" });
      return null;
    }
    return d;
  };

  const voidIt = async (i: Invoice) => {
    const reason = window.prompt(`Void ${inv(i.invoiceNo)} (${taka(i.total)})? Say why:`);
    if (!reason) return;
    if (await send(`/api/superadmin/billing/invoices/${i.id}`, "PATCH", { reason })) {
      setNotice({ ok: true, text: `${inv(i.invoiceNo)} voided.${i.paid > 0 ? ` ${taka(i.paid)} paid on it is now the clinic's credit.` : ""}` });
      load();
    }
  };
  const reverse = async (p: Payment) => {
    const reason = window.prompt(`Reverse ${rcv(p.receiptNo)} (${taka(p.amount)})? Say why:`);
    if (!reason) return;
    if (await send(`/api/superadmin/billing/payments/${p.id}`, "PATCH", { reason })) {
      setNotice({ ok: true, text: `${rcv(p.receiptNo)} reversed.` });
      load();
    }
  };

  if (!data) return <div className="py-20 text-center text-slate-400">Loading...</div>;
  const invoices = show === "unpaid" ? data.invoices.filter((i) => !i.voidedAt && i.total - i.paid > 0.004) : data.invoices;
  const stat = (label: string, value: number, tone = "text-slate-900 dark:text-slate-100") => (
    <div className="stat-card">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{label}</p>
      <p className={`text-xl font-bold ${tone}`}>{taka(value)}</p>
    </div>
  );

  return (
    <div className="w-full space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-600">
            <Wallet size={20} className="text-white" />
          </div>
          <div>
            <h1 className="page-title">Billing</h1>
            <p className="text-sm text-slate-400">Invoices to clinics and what they paid</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button className="btn-secondary" onClick={() => { setMode("invoice"); setNotice(null); }}><FilePlus size={15} /> New invoice</button>
          <button className="btn-primary" onClick={() => { setMode("payment"); setNotice(null); }}><Receipt size={15} /> Record payment</button>
        </div>
      </div>

      {notice && (
        <div className={`rounded-lg border px-4 py-3 text-sm ${notice.ok ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" : "border-red-200 bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300"}`}>
          {notice.text}
        </div>
      )}

      {mode === "invoice" && (
        <InvoiceForm
          clinics={data.clinics}
          clinicId={clinic}
          busy={busy}
          onClose={() => setMode(null)}
          onSave={async (body) => {
            const d = await send("/api/superadmin/billing/invoices", "POST", body);
            if (d) {
              setNotice({ ok: true, text: `${inv(d.invoiceNo)} issued for ${taka(d.total)}.${d.paid > 0 ? ` ${taka(d.paid)} of it was paid from the clinic's credit.` : ""}` });
              setMode(null);
              load();
            }
          }}
        />
      )}
      {mode === "payment" && (
        <PaymentForm
          clinics={data.clinics}
          clinicId={clinic}
          unpaid={data.invoices.filter((i) => !i.voidedAt && i.total - i.paid > 0.004)}
          busy={busy}
          onClose={() => setMode(null)}
          onSave={async (body) => {
            const d = await send("/api/superadmin/billing/payments", "POST", body);
            if (d) {
              const extra = Math.round((d.amount - d.allocated) * 100) / 100;
              setNotice({ ok: true, text: `${rcv(d.receiptNo)}: ${taka(d.amount)} recorded.${extra > 0 ? ` ${taka(extra)} is credit for the next invoice.` : ""}` });
              setMode(null);
              load();
            }
          }}
        />
      )}

      <div className="card flex flex-wrap items-end gap-3">
        <div>
          <label className="form-label">Clinic</label>
          <select className="form-input" value={clinic} onChange={(e) => setClinic(e.target.value)}>
            <option value="">All clinics</option>
            {data.clinics.map((c) => <option key={c.id} value={c.id}>{c.clinicName}</option>)}
          </select>
        </div>
        <div>
          <label className="form-label">From</label>
          <input type="date" className="form-input" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div>
          <label className="form-label">To</label>
          <input type="date" className="form-input" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        {(from || to || clinic) && <button className="btn-ghost btn-sm" onClick={() => { setFrom(""); setTo(""); setClinic(""); }}>Clear</button>}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {stat(from || to ? "Invoiced (dates)" : "Invoiced", data.summary.invoiced)}
        {stat(from || to ? "Collected (dates)" : "Collected", data.summary.collected, "text-emerald-700 dark:text-emerald-300")}
        {stat("Owed now", data.summary.outstanding, data.summary.outstanding > 0 ? "text-amber-700 dark:text-amber-300" : "text-slate-500")}
        {stat("Overdue", data.summary.overdue, data.summary.overdue > 0 ? "text-red-600 dark:text-red-300" : "text-slate-500")}
        {stat("Credit held", data.summary.credit)}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card space-y-2">
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">How late the money is</h3>
          <dl className="grid grid-cols-2 gap-y-1 text-sm">
            {[
              ["Not due yet", data.aging.notDue],
              ["1–30 days late", data.aging.d1_30],
              ["31–60 days late", data.aging.d31_60],
              ["61–90 days late", data.aging.d61_90],
              ["Over 90 days late", data.aging.d90],
            ].map(([l, v]) => (
              <div key={l as string} className="contents">
                <dt className="text-slate-500">{l}</dt>
                <dd className={`text-right ${(v as number) > 0 && l !== "Not due yet" ? "font-medium text-red-600 dark:text-red-300" : ""}`}>{taka(v as number)}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="card overflow-x-auto p-0 lg:col-span-2">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400 dark:border-slate-800">
                <th className="px-4 py-2">Clinic</th>
                <th className="px-4 py-2 text-right">Invoiced</th>
                <th className="px-4 py-2 text-right">Paid</th>
                <th className="px-4 py-2 text-right">Owed</th>
                <th className="px-4 py-2 text-right">Overdue</th>
                <th className="px-4 py-2 text-right">Credit</th>
              </tr>
            </thead>
            <tbody>
              {data.clinics
                .filter((c) => c.invoiced > 0 || c.paid > 0)
                .sort((a, b) => b.due - a.due)
                .map((c) => (
                  <tr key={c.id} className="cursor-pointer border-b border-slate-50 hover:bg-slate-50 dark:border-slate-900 dark:hover:bg-slate-900" onClick={() => setClinic(String(c.id))}>
                    <td className="px-4 py-2">{c.clinicName}</td>
                    <td className="px-4 py-2 text-right">{taka(c.invoiced)}</td>
                    <td className="px-4 py-2 text-right">{taka(c.paid)}</td>
                    <td className={`px-4 py-2 text-right ${c.due > 0 ? "font-medium" : "text-slate-400"}`}>{taka(c.due)}</td>
                    <td className={`px-4 py-2 text-right ${c.overdue > 0 ? "font-medium text-red-600 dark:text-red-300" : "text-slate-400"}`}>{taka(c.overdue)}</td>
                    <td className="px-4 py-2 text-right text-slate-500">{c.credit > 0 ? taka(c.credit) : "-"}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card overflow-x-auto p-0">
        <div className="flex items-center justify-between px-4 pt-3">
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Invoices</h3>
          <div className="flex gap-1.5 text-xs">
            {(["unpaid", "all"] as const).map((k) => (
              <button key={k} onClick={() => setShow(k)} className={`rounded-md border px-2.5 py-1 ${show === k ? "border-primary-600 bg-primary-600 text-white" : "border-slate-200 dark:border-slate-700"}`}>
                {k === "unpaid" ? "Unpaid" : "All"}
              </button>
            ))}
          </div>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400 dark:border-slate-800">
              <th className="px-4 py-2">Invoice</th>
              <th className="px-4 py-2">Clinic</th>
              <th className="px-4 py-2">For</th>
              <th className="px-4 py-2">Due</th>
              <th className="px-4 py-2 text-right">Total</th>
              <th className="px-4 py-2 text-right">Paid</th>
              <th className="px-4 py-2">Status</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody>
            {invoices.length === 0 && <tr><td colSpan={8} className="px-4 py-8 text-center text-slate-400">{show === "unpaid" ? "Nothing unpaid" : "No invoices"}</td></tr>}
            {invoices.map((i) => {
              const st = invoiceState(i);
              return (
                <tr key={i.id} className={`border-b border-slate-50 dark:border-slate-900 ${i.voidedAt ? "opacity-60" : ""}`}>
                  <td className="whitespace-nowrap px-4 py-2 font-mono text-xs">{inv(i.invoiceNo)}<div className="font-sans text-[11px] text-slate-400">{day(i.issueDate)}</div></td>
                  <td className="px-4 py-2">{i.clinicName}</td>
                  <td className="max-w-[18rem] px-4 py-2">{i.description}{i.voidReason && <div className="text-[11px] text-slate-400">Void: {i.voidReason}</div>}</td>
                  <td className="whitespace-nowrap px-4 py-2">{day(i.dueDate)}</td>
                  <td className="px-4 py-2 text-right">{taka(i.voidedAt ? i.amount - i.discount : i.total)}</td>
                  <td className="px-4 py-2 text-right">{taka(i.paid)}</td>
                  <td className="px-4 py-2"><span className={st.badge}>{st.label}</span></td>
                  <td className="whitespace-nowrap px-4 py-2 text-right">
                    <a href={`/superadmin/billing/invoices/${i.id}`} className="btn-ghost btn-icon btn-sm" aria-label="Print invoice" title="Print"><Printer size={14} /></a>
                    {!i.voidedAt && <button className="btn-ghost btn-sm text-red-600" onClick={() => voidIt(i)}>Void</button>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="card overflow-x-auto p-0">
        <h3 className="px-4 pt-3 text-sm font-semibold text-slate-700 dark:text-slate-200">Payments</h3>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400 dark:border-slate-800">
              <th className="px-4 py-2">Receipt</th>
              <th className="px-4 py-2">Clinic</th>
              <th className="px-4 py-2 text-right">Amount</th>
              <th className="px-4 py-2">Paid by</th>
              <th className="px-4 py-2">Paid for</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody>
            {data.payments.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">No payments</td></tr>}
            {data.payments.map((p) => {
              const left = Math.round((p.amount - p.allocated) * 100) / 100;
              return (
                <tr key={p.id} className={`border-b border-slate-50 dark:border-slate-900 ${p.reversedAt ? "opacity-60" : ""}`}>
                  <td className="whitespace-nowrap px-4 py-2 font-mono text-xs">{rcv(p.receiptNo)}<div className="font-sans text-[11px] text-slate-400">{day(p.date)}</div></td>
                  <td className="px-4 py-2">{p.clinicName}</td>
                  <td className={`px-4 py-2 text-right font-medium ${p.reversedAt ? "line-through" : ""}`}>{taka(p.amount)}</td>
                  <td className="px-4 py-2 text-slate-600 dark:text-slate-300">{p.method}{p.reference && <div className="text-[11px] text-slate-400">{p.reference}</div>}</td>
                  <td className="px-4 py-2 text-[12px]">
                    {p.reversedAt ? (
                      <span className="text-red-600">Reversed: {p.reverseReason}</span>
                    ) : (
                      <>
                        {p.allocations.map((a) => <span key={a.invoiceId} className="mr-2">{inv(a.invoiceNo)} <span className="text-slate-400">{taka(a.amount)}</span></span>)}
                        {left > 0 && <span className="text-emerald-700 dark:text-emerald-300">{taka(left)} credit</span>}
                      </>
                    )}
                    {p.by && <div className="text-slate-400">by {p.by}</div>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2 text-right">
                    <a href={`/superadmin/billing/receipts/${p.id}`} className="btn-ghost btn-icon btn-sm" aria-label="Print receipt" title="Print"><Printer size={14} /></a>
                    {!p.reversedAt && <button className="btn-ghost btn-sm text-red-600" onClick={() => reverse(p)}>Reverse</button>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function InvoiceForm({ clinics, clinicId, busy, onClose, onSave }: { clinics: ClinicBalance[]; clinicId: string; busy: boolean; onClose: () => void; onSave: (b: unknown) => void }) {
  const [f, setF] = useState({ licenseId: clinicId, description: "", amount: "", discount: "", issueDate: today(), dueDate: "", note: "" });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <form
      className="card space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({
          licenseId: Number(f.licenseId),
          description: f.description,
          amount: Number(f.amount),
          discount: Number(f.discount) || 0,
          issueDate: f.issueDate,
          ...(f.dueDate && { dueDate: f.dueDate }),
          note: f.note || null,
        });
      }}
    >
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">New invoice</h3>
        <button type="button" onClick={onClose} aria-label="Close"><X size={16} className="text-slate-400" /></button>
      </div>
      <p className="text-xs text-slate-500">Package invoices are made when you apply a package. Use this for anything else: setup, training, extra users...</p>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div>
          <label className="form-label">Clinic *</label>
          <select className="form-input" value={f.licenseId} onChange={set("licenseId")} required>
            <option value="">Select clinic</option>
            {clinics.map((c) => <option key={c.id} value={c.id}>{c.clinicName}</option>)}
          </select>
        </div>
        <div className="md:col-span-2">
          <label className="form-label">For *</label>
          <input className="form-input" value={f.description} onChange={set("description")} placeholder="Setup and training" required />
        </div>
        <div>
          <label className="form-label">Amount (৳) *</label>
          <input type="number" min="1" className="form-input" value={f.amount} onChange={set("amount")} required />
        </div>
        <div>
          <label className="form-label">Discount (৳)</label>
          <input type="number" min="0" className="form-input" value={f.discount} onChange={set("discount")} placeholder="0" />
        </div>
        <div>
          <label className="form-label">Invoice date</label>
          <input type="date" className="form-input" value={f.issueDate} onChange={set("issueDate")} />
        </div>
        <div>
          <label className="form-label">Due date</label>
          <input type="date" className="form-input" value={f.dueDate} min={f.issueDate} onChange={set("dueDate")} />
          <p className="mt-1 text-[11px] text-slate-400">Empty: the usual days after the invoice date (Settings)</p>
        </div>
        <div className="md:col-span-2">
          <label className="form-label">Note</label>
          <input className="form-input" value={f.note} onChange={set("note")} />
        </div>
      </div>
      <div className="flex justify-end"><button className="btn-primary" disabled={busy}>Issue invoice</button></div>
    </form>
  );
}

function PaymentForm({
  clinics,
  clinicId,
  unpaid,
  busy,
  onClose,
  onSave,
}: {
  clinics: ClinicBalance[];
  clinicId: string;
  unpaid: Invoice[];
  busy: boolean;
  onClose: () => void;
  onSave: (b: unknown) => void;
}) {
  const [f, setF] = useState({ licenseId: clinicId, amount: "", date: today(), method: "bKash", reference: "", note: "" });
  const [picked, setPicked] = useState<number[]>([]);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const mine = useMemo(() => unpaid.filter((i) => String(i.licenseId) === f.licenseId).sort((a, b) => a.dueDate.localeCompare(b.dueDate)), [unpaid, f.licenseId]);
  const owed = mine.reduce((s, i) => s + i.total - i.paid, 0);
  return (
    <form
      className="card space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ licenseId: Number(f.licenseId), amount: Number(f.amount), date: f.date, method: f.method, reference: f.reference || null, note: f.note || null, invoiceIds: picked });
      }}
    >
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">Record payment</h3>
        <button type="button" onClick={onClose} aria-label="Close"><X size={16} className="text-slate-400" /></button>
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div>
          <label className="form-label">Clinic *</label>
          <select className="form-input" value={f.licenseId} onChange={(e) => { setF({ ...f, licenseId: e.target.value }); setPicked([]); }} required>
            <option value="">Select clinic</option>
            {clinics.map((c) => <option key={c.id} value={c.id}>{c.clinicName}{c.due > 0 ? ` (owes ${taka(c.due)})` : ""}</option>)}
          </select>
        </div>
        <div>
          <label className="form-label">Amount (৳) *</label>
          <input type="number" min="1" className="form-input" value={f.amount} onChange={set("amount")} required />
          {owed > 0 && <button type="button" className="mt-1 text-[12px] text-primary-700 hover:underline" onClick={() => setF({ ...f, amount: String(Math.round(owed * 100) / 100) })}>All owed: {taka(owed)}</button>}
        </div>
        <div>
          <label className="form-label">Paid on *</label>
          <input type="date" className="form-input" value={f.date} max={today()} onChange={set("date")} required />
        </div>
        <div>
          <label className="form-label">Paid by</label>
          <select className="form-input" value={f.method} onChange={set("method")}>
            {METHODS.map((m) => <option key={m}>{m}</option>)}
          </select>
        </div>
        <div>
          <label className="form-label">Reference</label>
          <input className="form-input" value={f.reference} onChange={set("reference")} placeholder="TrxID, cheque no..." />
        </div>
        <div>
          <label className="form-label">Note</label>
          <input className="form-input" value={f.note} onChange={set("note")} />
        </div>
      </div>
      {mine.length > 0 && (
        <div>
          <p className="form-label">Pay these first <span className="font-normal text-slate-400">(optional: otherwise the oldest due first)</span></p>
          {mine.map((i) => (
            <label key={i.id} className="flex items-center gap-2 border-b border-slate-100 py-1 text-sm last:border-0 dark:border-slate-800">
              <input type="checkbox" checked={picked.includes(i.id)} onChange={() => setPicked((p) => (p.includes(i.id) ? p.filter((x) => x !== i.id) : [...p, i.id]))} />
              <span className="font-mono text-xs">{inv(i.invoiceNo)}</span>
              <span className="flex-1 truncate">{i.description}</span>
              <span className="text-[11px] text-slate-400">due {day(i.dueDate)}</span>
              <span className="w-24 text-right">{taka(i.total - i.paid)}</span>
            </label>
          ))}
        </div>
      )}
      <div className="flex justify-end"><button className="btn-primary" disabled={busy || !f.licenseId}>Record payment</button></div>
    </form>
  );
}
