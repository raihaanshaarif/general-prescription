"use client";
import { X } from "lucide-react";
import { PaymentActions } from "@/components/payment-actions";
import { formatCurrency } from "@/lib/utils";

interface Payment {
  id: number;
  amount: number;
  paymentMethod: string;
  date: string;
  note?: string;
  receiptNumber?: string;
  billNumber?: string;
  billType?: string;
  reversed?: boolean;
}

interface ViewPaymentsModalProps {
  payments: Payment[];
  onClose: () => void;
  /** Called after a payment is reversed, to reload the list and totals */
  onChanged?: () => void;
}

export function ViewPaymentsModal({ payments, onClose, onChanged }: ViewPaymentsModalProps) {
  const formatDate = (dateString: string) => {
    try {
      return new Date(dateString).toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
    } catch {
      return dateString;
    }
  };

  const totalPaid = payments.reduce((sum, p) => sum + (p.reversed ? 0 : p.amount), 0);
  const billLabel = (p: Payment) =>
    p.billType === "investigation" ? "Investigations" : p.billType === "treatment_plan" ? "Treatment plan" : p.billType || "";

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-popover max-w-2xl w-full mx-4 max-h-[90vh] overflow-auto">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 sticky top-0 bg-white">
          <h2 className="text-lg font-semibold text-slate-900">Payment History</h2>
          <button
            onClick={onClose}
            className="text-slate-500 hover:text-slate-700 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Content */}
        <div className="p-6">
          {payments.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-slate-500 text-sm">No payments recorded yet</p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Payments Table */}
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3 text-left font-semibold text-slate-900">
                        No.
                      </th>
                      <th className="px-4 py-3 text-left font-semibold text-slate-900">
                        Amount (BDT)
                      </th>
                      <th className="px-4 py-3 text-left font-semibold text-slate-900">
                        Date
                      </th>
                      <th className="px-4 py-3 text-left font-semibold text-slate-900">
                        Method
                      </th>
                      <th className="px-4 py-3 text-left font-semibold text-slate-900">
                        For
                      </th>
                      <th className="px-4 py-3 text-left font-semibold text-slate-900">
                        Receipt
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map((payment, idx) => (
                      <tr
                        key={payment.id}
                        className="border-b border-slate-100 hover:bg-slate-50 transition-colors"
                      >
                        <td className="px-4 py-3 text-slate-700">{idx + 1}</td>
                        <td className={`px-4 py-3 font-semibold ${payment.reversed ? "text-slate-400 line-through" : "text-slate-900"}`}>
                          {formatCurrency(payment.amount)}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {formatDate(payment.date)}
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-block bg-primary-100 text-primary-800 px-2 py-1 rounded text-xs font-medium">
                            {payment.paymentMethod || "Cash"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-600 text-xs">
                          {billLabel(payment)}
                          {payment.billNumber && <div className="font-mono text-[10px] text-slate-400">{payment.billNumber}</div>}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <PaymentActions paymentId={payment.id} reversed={payment.reversed} onReversed={onChanged} compact />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Total */}
              <div className="bg-slate-50 rounded-lg px-4 py-3 flex justify-between items-center">
                <span className="font-semibold text-slate-700">Total Paid:</span>
                <span className="text-xl font-bold text-emerald-600">
                  {formatCurrency(totalPaid)}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-600 text-white rounded-lg text-sm font-medium hover:bg-slate-700 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
