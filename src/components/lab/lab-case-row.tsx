"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, PackageCheck, Pencil, RotateCcw, Send, Undo2, X } from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";
import { LAB_STATUS, type LabStatus } from "@/lib/lab-cases";

export type LabCaseRowData = {
  id: number;
  caseNo: number;
  patientId: number;
  patientNo: number;
  patientName: string;
  doctorName: string;
  appointmentId: number | null;
  appointmentNo: number | null;
  vendorId: number;
  vendorName: string;
  work: string;
  teeth: string;
  shade: string;
  instructions: string;
  payable: number;
  paid: number;
  status: string;
  sentDate: string;
  dueDate: string;
  receivedDate: string;
  fittedDate: string;
  remakeCount: number;
  remakeReason: string;
  today: string;
};

const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400_000);

export const PAY_METHODS: [string, string][] = [
  ["Cash", "Cash"],
  ["MobileBanking", "Mobile Banking"],
  ["Bank", "Bank transfer"],
  ["Card", "Card"],
  ["Check", "Cheque"],
];

/** Paid / partly paid / unpaid, with what is still owed. */
export function PaymentBadge({ payable, paid }: { payable: number; paid: number }) {
  if (payable <= 0) return <span className="text-[11px] text-slate-400">No charge</span>;
  const due = Math.round((payable - paid) * 100) / 100;
  if (due <= 0) return <span className="badge badge-completed">Paid</span>;
  return (
    <span className={`badge ${paid > 0 ? "badge-warning" : "badge-danger"} whitespace-nowrap`} title={paid > 0 ? `${formatCurrency(paid)} paid` : undefined}>
      {formatCurrency(due)} due
    </span>
  );
}

type Mode = null | "receive" | "trial" | "resend" | "remake" | "cancel";

/** One lab case with the buttons that move it to its next step. */
export function LabCaseRow({ c, showMoney, canWrite }: { c: LabCaseRowData; showMoney: boolean; canWrite: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [mode, setMode] = useState<Mode>(null);
  const [f, setF] = useState({ reason: "", due: "", charge: "", pay: "", method: "Cash", note: "" });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((s) => ({ ...s, [k]: e.target.value }));
  const status = LAB_STATUS[c.status as LabStatus] ?? { label: c.status, badge: "badge badge-neutral" };
  const late = c.status === "sent" && c.dueDate && c.dueDate < c.today ? daysBetween(c.dueDate, c.today) : 0;
  const due = Math.max(0, Math.round((c.payable - c.paid) * 100) / 100);

  const open = (m: Mode) => {
    setError("");
    setF({ reason: "", due: "", charge: "", pay: "", method: "Cash", note: "" });
    setMode(m);
  };
  const act = async (body: Record<string, unknown>) => {
    setBusy(true);
    setError("");
    const res = await fetch(`/api/lab-cases/${c.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    setBusy(false);
    if (!res.ok) return setError((await res.json().catch(() => null))?.error || "Could not change it");
    setMode(null);
    router.refresh();
  };
  const small = "form-input h-8 text-xs";
  const payFields = showMoney && due > 0 && (
    <div className="flex items-center gap-1.5">
      <input type="number" min="0" step="1" value={f.pay} onChange={set("pay")} className={`${small} w-28`} placeholder={`Pay now (${formatCurrency(due)} due)`} aria-label="Pay the lab now" />
      <select value={f.method} onChange={set("method")} className={`${small} w-auto`} aria-label="Paid by">
        {PAY_METHODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      <button type="button" className="btn-ghost btn-sm text-[11px]" onClick={() => setF((s) => ({ ...s, pay: String(due) }))}>Full</button>
    </div>
  );
  const buttons = (label: string, onGo: () => void, disabled = false) => (
    <div className="flex items-center gap-1.5">
      <button type="button" className="btn-primary btn-sm" disabled={busy || disabled} onClick={onGo}>{busy ? "Saving..." : label}</button>
      <button type="button" className="btn-ghost btn-sm" onClick={() => setMode(null)}>Back</button>
    </div>
  );

  return (
    <tr className={c.status === "cancelled" ? "opacity-60" : ""}>
      <td className="whitespace-nowrap">
        <Link href={`/dashboard/lab-work/${c.id}`} className="font-mono text-xs text-primary-700 hover:underline dark:text-primary-300">
          LAB-{c.caseNo}
        </Link>
        {c.appointmentId && (
          <Link href={`/dashboard/appointments/${c.appointmentId}`} className="block text-[11px] text-slate-500 hover:underline">
            APPN-{c.appointmentNo}
          </Link>
        )}
      </td>
      <td>
        <Link href={`/dashboard/patients/${c.patientId}`} className="font-medium text-slate-900 hover:underline dark:text-slate-100">
          {c.patientName}
        </Link>{" "}
        <span className="font-mono text-[11px] text-primary-700 dark:text-primary-400">PIDN-{c.patientNo}</span>
        <div className="text-[11px] text-slate-400">{c.doctorName}</div>
      </td>
      <td className="max-w-[16rem]">
        <div className="text-slate-800 dark:text-slate-100">
          {c.work}
          {c.teeth && <span className="text-slate-500"> · {c.teeth}</span>}
          {c.shade && <span className="text-slate-500"> · {c.shade}</span>}
        </div>
        {c.instructions && <div className="truncate text-[11px] text-slate-400" title={c.instructions}>{c.instructions}</div>}
        {c.remakeCount > 0 && (
          <div className="text-[11px] text-amber-700 dark:text-amber-300" title={c.remakeReason}>
            Remake {c.remakeCount}: {c.remakeReason}
          </div>
        )}
      </td>
      <td className="text-slate-600 dark:text-slate-300">
        {showMoney ? (
          <Link href={`/dashboard/lab-work/labs/${c.vendorId}`} className="hover:underline">{c.vendorName}</Link>
        ) : (
          c.vendorName
        )}
      </td>
      <td className="whitespace-nowrap">{formatDate(c.sentDate)}</td>
      <td className="whitespace-nowrap">
        {c.status === "sent" ? (
          c.dueDate ? (
            <span className={late ? "font-medium text-red-600 dark:text-red-300" : ""}>
              {formatDate(c.dueDate)}
              {late > 0 && <span className="block text-[11px]">{late} day{late === 1 ? "" : "s"} late</span>}
            </span>
          ) : (
            <span className="text-slate-400">not set</span>
          )
        ) : c.receivedDate ? (
          <span className="text-[12px] text-slate-500">back {formatDate(c.receivedDate)}</span>
        ) : (
          "-"
        )}
      </td>
      {showMoney && (
        <td className="whitespace-nowrap text-right">
          {c.payable > 0 && <div className="text-[12px] text-slate-600 dark:text-slate-300">{formatCurrency(c.payable)}</div>}
          <PaymentBadge payable={c.payable} paid={c.paid} />
        </td>
      )}
      <td>
        <span className={`${status.badge} whitespace-nowrap`}>{status.label}</span>
        {c.fittedDate && <div className="text-[11px] text-slate-400">{formatDate(c.fittedDate)}</div>}
      </td>
      <td className="whitespace-nowrap text-right">
        {mode === "receive" ? (
          <div className="ml-auto flex max-w-sm flex-col items-end gap-1.5">
            {payFields}
            {buttons("Received", () => act({ action: "received", ...(Number(f.pay) > 0 && { payment: { amount: Number(f.pay), method: f.method } }) }))}
          </div>
        ) : mode === "trial" || mode === "resend" ? (
          <div className="ml-auto flex max-w-xs flex-col items-end gap-1.5">
            <input value={f.note} onChange={set("note")} className={small} placeholder={mode === "trial" ? "What came back (wax try-in, bisque...)" : "What to change, if anything"} autoFocus />
            {mode === "resend" && <input type="date" value={f.due} min={c.today} onChange={set("due")} className={`${small} w-auto`} aria-label="New due date" />}
            {buttons(mode === "trial" ? "Back for trial" : "Send back", () =>
              act(mode === "trial" ? { action: "trial", note: f.note } : { action: "resend", note: f.note, ...(f.due && { dueDate: f.due }) })
            )}
          </div>
        ) : mode === "remake" ? (
          <div className="ml-auto flex max-w-xs flex-col items-end gap-1.5">
            <input value={f.reason} onChange={set("reason")} className={small} placeholder="Why it goes back (shade, fit...)" autoFocus />
            <div className="flex items-center gap-1.5">
              <input type="date" value={f.due} min={c.today} onChange={set("due")} className={`${small} w-auto`} aria-label="New due date" />
              {showMoney && <input type="number" min="0" step="1" value={f.charge} onChange={set("charge")} className={`${small} w-28`} placeholder="Lab charge (0 = free)" aria-label="What the lab charges for the remake" />}
            </div>
            {buttons("Send for remake", () => act({ action: "remake", reason: f.reason, dueDate: f.due, charge: Number(f.charge) || 0 }), !f.reason.trim())}
          </div>
        ) : mode === "cancel" ? (
          <div className="ml-auto flex max-w-xs flex-col items-end gap-1.5">
            <input value={f.reason} onChange={set("reason")} className={small} placeholder="Why (optional)" autoFocus />
            {showMoney && c.payable > 0 && (
              <input type="number" min="0" step="1" value={f.charge} onChange={set("charge")} className={`${small} w-44`} placeholder="Lab still charges (0 = nothing)" aria-label="What the lab still charges" />
            )}
            {c.paid > 0 && <p className="max-w-[16rem] whitespace-normal text-[11px] text-slate-500">{formatCurrency(c.paid)} paid on this case becomes credit with {c.vendorName}, less any charge.</p>}
            {buttons(`Cancel LAB-${c.caseNo}`, () => act({ action: "cancel", reason: f.reason, charge: Number(f.charge) || 0 }))}
          </div>
        ) : (
          <div className="inline-flex flex-wrap justify-end gap-1">
            {c.status === "sent" && (
              <>
                <button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={() => (showMoney && due > 0 ? open("receive") : act({ action: "received" }))}>
                  <PackageCheck size={13} /> Received
                </button>
                <button type="button" className="btn-ghost btn-sm" disabled={busy} onClick={() => open("trial")} title="Back for a try-in, then returns to the lab">
                  Trial
                </button>
              </>
            )}
            {canWrite && c.status === "trial" && (
              <button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={() => open("resend")}>
                <Send size={13} /> Send back
              </button>
            )}
            {canWrite && ["received", "sent", "trial"].includes(c.status) && (
              <button type="button" className="btn-success btn-sm" disabled={busy} onClick={() => act({ action: "fitted" })}>
                <Check size={13} /> Fitted
              </button>
            )}
            {canWrite && (c.status === "received" || c.status === "fitted" || c.status === "trial") && (
              <button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={() => open("remake")} title="Send it back to be made again">
                <RotateCcw size={13} /> Remake
              </button>
            )}
            {canWrite && c.status !== "cancelled" && (
              <Link href={`/dashboard/lab-work/${c.id}/edit`} className="btn-ghost btn-icon btn-sm" aria-label="Edit lab case" title="Edit">
                <Pencil size={13} />
              </Link>
            )}
            {canWrite && ["sent", "trial", "received"].includes(c.status) && (
              <button type="button" className="btn-ghost btn-icon btn-sm text-red-600" aria-label="Cancel lab case" title="Cancel" disabled={busy} onClick={() => open("cancel")}>
                <X size={14} />
              </button>
            )}
            {canWrite && c.status === "cancelled" && (
              <button type="button" className="btn-ghost btn-sm" disabled={busy} onClick={() => act({ action: "reopen" })}>
                <Undo2 size={13} /> Reopen
              </button>
            )}
          </div>
        )}
        {error && <p className="mt-1 whitespace-normal text-[11px] text-red-600">{error}</p>}
      </td>
    </tr>
  );
}
