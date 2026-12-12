"use client";

import { useState, useEffect } from "react";
import { AlertCircle, CheckCircle2, Loader, X } from "lucide-react";
import { dateKey } from "@/lib/clinic-time";
import { formatCurrency } from "@/lib/utils";

const PAYMENT_METHODS = [
  { value: "Cash", label: "💵 Cash" },
  { value: "Card", label: "💳 Card" },
  { value: "MobileBanking", label: "📱 Mobile Banking" },
  { value: "Check", label: "🏦 Check" },
  { value: "Online", label: "💻 Online Transfer" },
];

interface Bill {
  id: number;
  billNumber: string;
  appointmentId: number | null;
  prescriptionId: number | null;
  treatmentType: string;
  netAmount: number;
  paidAmount: number;
  dueAmount: number;
  billStatus: string;
}

interface PaymentFormProps {
  patientId: number;
  onSuccess?: (result: any) => void;
  onClose?: () => void;
}

export function PaymentForm({
  patientId,
  onSuccess,
  onClose,
}: PaymentFormProps) {
  const [bills, setBills] = useState<Bill[]>([]);
  const [selectedBillId, setSelectedBillId] = useState<number | null>(null);
  const [amount, setAmount] = useState<string>("");
  const [paymentMethod, setPaymentMethod] = useState("Cash");
  const [paymentDate, setPaymentDate] = useState(dateKey());
  const [note, setNote] = useState("");
  const [transactionRef, setTransactionRef] = useState("");

  const [loading, setLoading] = useState(false);
  const [loadingBills, setLoadingBills] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [result, setResult] = useState<any>(null);

  // Fetch bills on mount
  useEffect(() => {
    const fetchBills = async () => {
      try {
        const res = await fetch(`/api/patient/${patientId}/ledger`);
        if (res.ok) {
          const data = await res.json();
          const dueBills = data.bills.filter((b: Bill) => (b.dueAmount || 0) > 0);
          setBills(dueBills);
          if (dueBills.length > 0) {
            setSelectedBillId(dueBills[0].id);
            setAmount((dueBills[0].dueAmount || 0).toString());
          }
        }
      } catch (err) {
        console.error("Error fetching bills:", err);
      } finally {
        setLoadingBills(false);
      }
    };

    fetchBills();
  }, [patientId]);

  const selectedBill = bills.find(b => b.id === selectedBillId);
  const numAmount = parseFloat(amount) || 0;
  const isValid =
    numAmount > 0 &&
    selectedBillId &&
    selectedBill &&
    numAmount <= (selectedBill.dueAmount || 0) &&
    paymentMethod &&
    paymentDate;

  const handleBillChange = (billId: number) => {
    setSelectedBillId(billId);
    const bill = bills.find(b => b.id === billId);
    if (bill) {
      setAmount((bill.dueAmount || 0).toString());
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBillId) return;

    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`/api/bill/${selectedBillId}/payment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: numAmount,
          paymentMethod,
          paymentDate,
          note: note || undefined,
          transactionRef: transactionRef || undefined,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to record payment");
      }

      const data = await response.json();
      setResult(data);
      setSuccess(true);

      setTimeout(() => {
        onSuccess?.(data);
      }, 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error recording payment");
    } finally {
      setLoading(false);
    }
  };

  if (success && result) {
    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
        <div className="bg-white rounded-lg p-6 max-w-md w-full">
          <div className="text-center">
            <div className="flex justify-center mb-4">
              <CheckCircle2 size={48} className="text-emerald-600" />
            </div>
            <h3 className="text-lg font-semibold text-slate-900 mb-2">
              Payment Recorded Successfully
            </h3>
            <div className="space-y-2 mb-6 text-sm bg-slate-50 p-3 rounded">
              <p>
                <strong>Receipt Number:</strong> {result.payment?.receiptNumber || 'N/A'}
              </p>
              <p>
                <strong>Amount:</strong> {formatCurrency(Number(result.payment?.amount || 0))}
              </p>
              <p>
                <strong>Bill Number:</strong> {result.updatedBill?.billNumber || 'N/A'}
              </p>
              <p>
                <strong>New Due Amount:</strong> {formatCurrency(Number(result.updatedBill?.dueAmount || 0))}
              </p>
            </div>
            <button
              onClick={() => onClose?.()}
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
      <div className="bg-white border border-slate-200 rounded-lg p-6 max-w-md w-full max-h-96 overflow-y-auto">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-semibold text-slate-900">
            Record Payment
          </h3>
          <button
            onClick={() => onClose?.()}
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
                onChange={(e) => handleBillChange(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              >
                {bills.map(bill => (
                  <option key={bill.id} value={bill.id}>
                    {bill.billNumber} {bill.prescriptionId ? `• RX-${bill.prescriptionId}` : ""} ({bill.treatmentType}) - Due: {formatCurrency(Number(bill.dueAmount || 0))}
                  </option>
                ))}
              </select>
            </div>

            {/* Amount */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Payment Amount *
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

            {/* Payment Method */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Payment Method *
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              >
                {PAYMENT_METHODS.map(method => (
                  <option key={method.value} value={method.value}>
                    {method.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Payment Date */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Payment Date *
              </label>
              <input
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
            </div>

            {/* Transaction Reference */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Transaction Reference
              </label>
              <input
                type="text"
                value={transactionRef}
                onChange={(e) => setTransactionRef(e.target.value)}
                placeholder="e.g., Check #, TXN ID"
                className="w-full px-3 py-2 border border-slate-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
            </div>

            {/* Note */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Note
              </label>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Additional notes..."
                className="w-full px-3 py-2 border border-slate-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                rows={2}
              />
            </div>

            {/* Buttons */}
            <div className="flex gap-2 pt-3">
              <button
                type="button"
                onClick={() => onClose?.()}
                className="flex-1 px-3 py-2 bg-slate-200 hover:bg-slate-300 text-slate-900 rounded text-sm font-medium transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!isValid || loading}
                className="flex-1 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-400 text-white rounded text-sm font-medium transition flex items-center justify-center gap-2"
              >
                {loading ? (
                  <>
                    <Loader size={16} className="animate-spin" />
                    Recording...
                  </>
                ) : (
                  'Record Payment'
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
