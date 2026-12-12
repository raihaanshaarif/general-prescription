"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { formatCurrency, formatDate } from "@/lib/utils";

type Row = {
  id: number;
  adjustmentNumber: string;
  type: string;
  amount: number;
  reason: string;
  status: string;
  requestedAt: string;
  requestedBy: string;
  decidedAt: string | null;
  decidedBy: string;
  decisionNote: string | null;
  patient: { id: number; name: string; patientNo: number };
  bill: { number: string; description: string | null; net: number; due: number };
  canDecide: boolean;
};

const TYPE_LABEL: Record<string, string> = { discount: "Discount", waiver: "Waiver", correction: "Correction" };

/**
 * Discount, waiver and correction requests, with Approve and Reject for an admin.
 * `status="pending"` lists what is waiting; "decided" the last 50 approved or rejected.
 * With `patientId`, only that patient's. `refreshKey` reloads it; `onChanged` runs after a decision.
 */
export function AdjustmentRequests({
  status = "pending",
  patientId,
  refreshKey = 0,
  onChanged,
  hideWhenEmpty = false,
}: {
  status?: "pending" | "decided";
  patientId?: number;
  refreshKey?: number;
  onChanged?: () => void;
  hideWhenEmpty?: boolean;
}) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [rejecting, setRejecting] = useState<{ id: number; reason: string } | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const res = await fetch(`/api/bill-adjustment?status=${status}${patientId ? `&patientId=${patientId}` : ""}`);
    setRows(res.ok ? await res.json() : []);
  }, [status, patientId]);
  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const decide = async (id: number, approve: boolean, reason = "") => {
    setBusy(id);
    setError("");
    const res = await fetch(`/api/bill-adjustment/${id}/approve`, {
      method: approve ? "PUT" : "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(approve ? {} : { rejectionReason: reason }),
    });
    setBusy(null);
    if (!res.ok) {
      setError((await res.json().catch(() => null))?.error || "Could not save the decision");
      return;
    }
    setRejecting(null);
    await load();
    onChanged?.();
  };

  if (rows === null) return hideWhenEmpty ? null : <p className="px-4 py-6 text-sm text-slate-400">Loading…</p>;
  if (rows.length === 0) {
    return hideWhenEmpty ? null : (
      <p className="px-4 py-8 text-center text-sm text-slate-400">{status === "pending" ? "No requests are waiting" : "No decisions yet"}</p>
    );
  }

  return (
    <div>
      {error && <p className="px-4 pb-2 text-sm text-red-600">{error}</p>}
      <div className="table-container border-0 shadow-none">
        <table className="data-table">
          <thead>
            <tr>
              {!patientId && <th>Patient</th>}
              <th>Bill</th>
              <th>Request</th>
              <th className="text-right">Amount</th>
              <th>Asked by</th>
              <th className="text-right">{status === "pending" ? "" : "Decision"}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                {!patientId && (
                  <td>
                    <Link href={`/dashboard/patients/${r.patient.id}/ledger`} className="font-medium text-primary-700 hover:underline dark:text-primary-300">
                      {r.patient.name}
                    </Link>
                    <div className="font-mono text-[11px] text-slate-400">PIDN-{r.patient.patientNo}</div>
                  </td>
                )}
                <td>
                  <span className="font-mono text-xs">{r.bill.number}</span>
                  <div className="max-w-[16rem] truncate text-[12px] text-slate-500">{r.bill.description}</div>
                  <div className="text-[11px] text-slate-400">Due now {formatCurrency(r.bill.due)}</div>
                </td>
                <td className="max-w-[18rem]">
                  <span className="badge badge-neutral">{TYPE_LABEL[r.type] ?? r.type}</span>
                  <div className="mt-0.5 text-[12px] text-slate-600 dark:text-slate-300">{r.reason}</div>
                </td>
                <td className="text-right font-semibold">{formatCurrency(r.amount)}</td>
                <td className="text-[12px] text-slate-600 dark:text-slate-300">
                  {r.requestedBy}
                  <div className="text-[11px] text-slate-400">{formatDate(r.requestedAt)}</div>
                </td>
                <td className="text-right">
                  {r.status !== "pending" ? (
                    <div className="text-[12px]">
                      <span className={r.status === "approved" ? "badge badge-completed" : "badge badge-danger"}>{r.status === "approved" ? "Approved" : "Rejected"}</span>
                      <div className="mt-0.5 text-slate-500">
                        {r.decidedBy}
                        {r.decidedAt ? ` · ${formatDate(r.decidedAt)}` : ""}
                      </div>
                      {r.status === "rejected" && r.decisionNote && <div className="text-slate-400">{r.decisionNote}</div>}
                    </div>
                  ) : !r.canDecide ? (
                    <span className="badge badge-warning">Waiting for an admin</span>
                  ) : rejecting?.id === r.id ? (
                    <form
                      className="flex items-center justify-end gap-1.5"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (rejecting.reason.trim()) decide(r.id, false, rejecting.reason.trim());
                      }}
                    >
                      <input
                        autoFocus
                        aria-label="Reason for rejecting"
                        className="form-input h-8 w-44 text-[12px]"
                        placeholder="Reason for rejecting"
                        value={rejecting.reason}
                        onChange={(e) => setRejecting({ id: r.id, reason: e.target.value })}
                      />
                      <button type="submit" className="btn-danger btn-sm" disabled={busy === r.id || !rejecting.reason.trim()}>
                        Reject
                      </button>
                      <button type="button" className="btn-secondary btn-sm" onClick={() => setRejecting(null)}>
                        Cancel
                      </button>
                    </form>
                  ) : (
                    <div className="flex justify-end gap-1.5">
                      <button type="button" className="btn-primary btn-sm" disabled={busy === r.id} onClick={() => decide(r.id, true)}>
                        Approve
                      </button>
                      <button type="button" className="btn-secondary btn-sm" disabled={busy === r.id} onClick={() => setRejecting({ id: r.id, reason: "" })}>
                        Reject
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Waiting and decided lists together: a decision moves the request from one to the other. */
export function AdjustmentBoard() {
  const [key, setKey] = useState(0);
  return (
    <>
      <div className="card p-0">
        <h2 className="px-4 pt-4 font-semibold text-slate-900 dark:text-slate-100">Waiting</h2>
        <AdjustmentRequests status="pending" onChanged={() => setKey((k) => k + 1)} />
      </div>
      <div className="card p-0">
        <h2 className="px-4 pt-4 font-semibold text-slate-900 dark:text-slate-100">Decided</h2>
        <AdjustmentRequests status="decided" refreshKey={key} />
      </div>
    </>
  );
}
