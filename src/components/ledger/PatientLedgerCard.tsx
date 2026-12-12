"use client";

import { useEffect, useState } from "react";
import { AlertCircle, TrendingDown } from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";

interface LedgerSummary {
  totalBilledAmount: number;
  totalPaidAmount: number;
  totalWrittenOffAmount: number;
  totalDueAmount: number;
  accountStatus: string;
  suspensionReason?: string;
  suspendedUntil?: string;
}

interface PatientLedgerCardProps {
  patientId: number;
  onManageLedger?: () => void;
}

export function PatientLedgerCard({ patientId, onManageLedger }: PatientLedgerCardProps) {
  const [ledger, setLedger] = useState<LedgerSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchLedger = async () => {
      try {
        setLoading(true);
        const response = await fetch(`/api/patient/${patientId}/ledger`);
        if (!response.ok) throw new Error("Failed to fetch ledger");
        const data = await response.json();
        setLedger(data.ledger);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Error loading ledger");
      } finally {
        setLoading(false);
      }
    };

    fetchLedger();
  }, [patientId]);

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-4 animate-pulse">
        <div className="h-4 bg-slate-200 rounded w-24 mb-4"></div>
        <div className="grid grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="space-y-2">
              <div className="h-3 bg-slate-200 rounded w-16"></div>
              <div className="h-5 bg-slate-200 rounded w-20"></div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (error || !ledger) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4">
        <div className="flex items-center gap-2 text-red-700">
          <AlertCircle size={18} />
          <span>Error loading patient ledger</span>
        </div>
      </div>
    );
  }

  const isSuspended = ledger.accountStatus === "suspended";
  const isDanger = ledger.totalDueAmount > ledger.totalBilledAmount * 0.5; // Due > 50% of billed

  return (
    <div className={`border rounded-lg p-5 ${
      isSuspended ? "bg-red-50 border-red-300" : 
      isDanger ? "bg-yellow-50 border-yellow-300" : 
      "bg-primary-50 border-primary-300"
    }`}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold text-slate-900 flex items-center gap-2">
          💰 Patient Financial Account
          {isSuspended && <span className="text-xs bg-red-200 text-red-700 px-2 py-1 rounded">SUSPENDED</span>}
        </h3>
        {onManageLedger && (
          <button
            onClick={onManageLedger}
            className="text-sm px-3 py-1 bg-primary-600 hover:bg-primary-700 text-white rounded transition"
          >
            Manage
          </button>
        )}
      </div>

      {isSuspended && ledger.suspendedUntil && (
        <div className="mb-4 p-3 bg-red-100 border border-red-300 rounded text-red-800 text-sm">
          <strong>Account Suspended</strong> {ledger.suspensionReason && `: ${ledger.suspensionReason}`}
          <br />
          Until: {formatDate(ledger.suspendedUntil)}
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Total Billed */}
        <div>
          <p className="text-xs text-slate-600 uppercase tracking-wide mb-1">Total Billed</p>
          <p className="text-lg font-bold text-slate-900">
            {formatCurrency(ledger.totalBilledAmount)}
          </p>
        </div>

        {/* Total Paid */}
        <div>
          <p className="text-xs text-slate-600 uppercase tracking-wide mb-1">Total Paid</p>
          <p className="text-lg font-bold text-emerald-600">
            {formatCurrency(ledger.totalPaidAmount)}
          </p>
        </div>

        {/* Total Due */}
        <div>
          <p className="text-xs text-slate-600 uppercase tracking-wide mb-1">Total Due</p>
          <p className={`text-lg font-bold ${
            ledger.totalDueAmount > 0 ? "text-red-600" : "text-emerald-600"
          }`}>
            {formatCurrency(ledger.totalDueAmount)}
          </p>
        </div>

        {/* Written Off */}
        <div>
          <p className="text-xs text-slate-600 uppercase tracking-wide mb-1">Written Off</p>
          <p className="text-lg font-bold text-slate-700">
            {formatCurrency(ledger.totalWrittenOffAmount)}
          </p>
        </div>
      </div>

      {/* Payment Progress Bar */}
      {ledger.totalBilledAmount > 0 && (
        <div className="mt-4">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs text-slate-700 font-medium">Payment Progress</p>
            <p className="text-xs text-slate-600">
              {Math.round((ledger.totalPaidAmount / ledger.totalBilledAmount) * 100)}%
            </p>
          </div>
          <div className="w-full bg-slate-300 rounded-full h-2 overflow-hidden">
            <div
              className="bg-emerald-500 h-full transition-all duration-300"
              style={{
                width: `${Math.min(
                  (ledger.totalPaidAmount / ledger.totalBilledAmount) * 100,
                  100
                )}%`,
              }}
            ></div>
          </div>
        </div>
      )}

      {/* Warning for large due amounts */}
      {isDanger && !isSuspended && (
        <div className="mt-4 p-3 bg-yellow-100 border border-yellow-300 rounded text-yellow-800 text-sm flex items-start gap-2">
          <TrendingDown size={16} className="flex-shrink-0 mt-0.5" />
          <span>
            Patient has outstanding balance of <strong>{formatCurrency(ledger.totalDueAmount)}</strong>. 
            Consider collection follow-up.
          </span>
        </div>
      )}
    </div>
  );
}
