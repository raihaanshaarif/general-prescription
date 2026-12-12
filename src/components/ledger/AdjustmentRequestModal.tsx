"use client";

import { useState, useEffect } from "react";
import { AlertCircle, CheckCircle2, Loader, X } from "lucide-react";
import { formatCurrency } from "@/lib/utils";

const ADJUSTMENT_TYPES = [
  {
    value: "discount",
    label: "Discount",
    description: "Professional discount on treatment",
  },
  {
    value: "waiver",
    label: "Waiver",
    description: "Waive amount due to hardship or error",
  },
  {
    value: "correction",
    label: "Correction",
    description: "Correction due to billing error",
  },
];

interface Bill {
  id: number;
  billNumber: string;
  treatmentType: string;
  netAmount: number;
  dueAmount: number;
}

interface AdjustmentRequestModalProps {
  patientId: number;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (result: any) => void;
}

export function AdjustmentRequestModal({
  patientId,
  isOpen,
  onClose,
  onSuccess,
}: AdjustmentRequestModalProps) {
  const [bills, setBills] = useState<Bill[]>([]);
  const [selectedBillId, setSelectedBillId] = useState<number | null>(null);
  const [adjustmentType, setAdjustmentType] = useState("discount");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");

  const [loading, setLoading] = useState(false);
  const [loadingBills, setLoadingBills] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [result, setResult] = useState<any>(null);

  // Fetch bills on mount
  useEffect(() => {
    if (!isOpen) return;

    const fetchBills = async () => {
      try {
        const res = await fetch(`/api/patient/${patientId}/ledger`);
        if (res.ok) {
          const data = await res.json();
          const bills = data.bills.filter((b: Bill) => (b.dueAmount || 0) > 0);
          setBills(bills);
          if (bills.length > 0) {
            setSelectedBillId(bills[0].id);
          }
        }
      } catch (err) {
        console.error("Error fetching bills:", err);
      } finally {
        setLoadingBills(false);
      }
    };

    fetchBills();
  }, [isOpen, patientId]);

  const selectedBill = bills.find(b => b.id === selectedBillId);
  const numAmount = parseFloat(amount) || 0;
  const isValid =
    numAmount > 0 &&
    selectedBillId &&
    selectedBill &&
    numAmount <= (selectedBill.dueAmount || 0) &&
    reason.trim() &&
    adjustmentType;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBillId) return;

    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`/api/bill/${selectedBillId}/adjustment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          adjustmentType,
          adjustmentAmount: numAmount,
          adjustmentReason: reason.trim(),
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to request adjustment");
      }

      const data = await response.json();
      setResult(data);
      setSuccess(true);

      onSuccess?.(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error requesting adjustment");
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  if (success && result) {
    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
        <div className="bg-white rounded-lg p-6 max-w-md w-full">
          <div className="text-center">
            <div className="flex justify-center mb-4">
              <CheckCircle2 size={48} className="text-emerald-600" />
            </div>
            <h3 className="text-lg font-semibold text-slate-900 mb-2">
              {result.applied ? "Adjustment applied" : "Adjustment request sent"}
            </h3>
            <div className="space-y-2 mb-6 text-sm bg-slate-50 p-3 rounded">
              <p>
                <strong>Bill:</strong> {selectedBill?.billNumber || 'N/A'}
              </p>
              <p>
                <strong>Type:</strong> {adjustmentType}
              </p>
              <p>
                <strong>Amount:</strong> {formatCurrency(Number(amount))}
              </p>
              <p>
                <strong>Status:</strong> {result.applied ? "Taken off the bill" : "Waiting for an admin to approve"}
              </p>
            </div>
            <button
              onClick={() => {
                onClose();
                setSuccess(false);
                setAmount("");
                setReason("");
              }}
              className="w-full px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded transition"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white border border-slate-200 rounded-lg p-6 max-w-md w-full max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-semibold text-slate-900">
            Request Adjustment
          </h3>
          <button
            onClick={onClose}
            className="text-slate-500 hover:text-slate-700"
          >
            <X size={20} />
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded flex items-start gap-2">
            <AlertCircle size={16} className="text-red-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-red-900 text-sm">Error</p>
              <p className="text-xs text-red-700">{error}</p>
            </div>
          </div>
        )}

        {loadingBills ? (
          <div className="flex items-center justify-center py-6">
            <Loader size={20} className="animate-spin text-primary-600" />
          </div>
        ) : bills.length === 0 ? (
          <div className="py-6 text-center text-slate-500">
            <p>No bills with outstanding balance</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            {/* Select Bill */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Select Bill
              </label>
              <select
                value={selectedBillId || ''}
                onChange={(e) => setSelectedBillId(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              >
                {bills.map(bill => (
                  <option key={bill.id} value={bill.id}>
                    {bill.billNumber} ({bill.treatmentType}) - Due: {formatCurrency(Number(bill.dueAmount || 0))}
                  </option>
                ))}
              </select>
            </div>

            {/* Adjustment Type */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Adjustment Type *
              </label>
              <select
                value={adjustmentType}
                onChange={(e) => setAdjustmentType(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              >
                {ADJUSTMENT_TYPES.map(type => (
                  <option key={type.value} value={type.value}>
                    {type.label} - {type.description}
                  </option>
                ))}
              </select>
            </div>

            {/* Amount */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Adjustment Amount *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                max={selectedBill?.dueAmount || 0}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="Enter amount"
                className="w-full px-3 py-2 border border-slate-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
              {selectedBill && (
                <p className="text-xs text-slate-500 mt-1">
                  Maximum: {formatCurrency(Number(selectedBill.dueAmount || 0))}
                </p>
              )}
            </div>

            {/* Reason */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Reason *
              </label>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Explain the reason for this adjustment..."
                className="w-full px-3 py-2 border border-slate-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                rows={3}
              />
            </div>

            {/* Buttons */}
            <div className="flex gap-2 pt-3">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 px-3 py-2 bg-slate-200 hover:bg-slate-300 text-slate-900 rounded text-sm font-medium transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!isValid || loading}
                className="flex-1 px-3 py-2 bg-primary-600 hover:bg-primary-700 disabled:bg-slate-400 text-white rounded text-sm font-medium transition flex items-center justify-center gap-2"
              >
                {loading ? (
                  <>
                    <Loader size={16} className="animate-spin" />
                    Submitting...
                  </>
                ) : (
                  'Submit'
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
