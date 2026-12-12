'use client';
import { PagedBody } from "@/components/pagination";
import { Fragment } from "react";

import { useEffect, useState, use } from 'react';
import { WriteOffModal } from '@/components/ledger/WriteOffModal';
import { PaymentForm } from '@/components/ledger/PaymentForm';
import { AdjustmentRequestModal } from '@/components/ledger/AdjustmentRequestModal';
import { AdjustmentRequests } from '@/components/ledger/adjustment-requests';
import { AlertCircle, TrendingDown, RotateCcw } from 'lucide-react';
import { PaymentActions } from "@/components/payment-actions";
import { formatCurrency, formatDate } from "@/lib/utils";

interface LedgerSummary {
  totalBilledAmount: string;
  totalPaidAmount: string;
  totalDueAmount: string;
  totalWrittenOffAmount: string;
  accountStatus: string;
}

interface Bill {
  id: number;
  billNumber: string;
  appointmentId: number | null;
  prescriptionId: number | null;
  treatmentType: string;
  subtotal: number;
  discountValue: number;
  netAmount: number;
  paidAmount: number;
  dueAmount: number;
  billStatus: string;
  daysOverdue: number;
  createdAt: string;
  recentPayments: Array<{
    id: number;
    amount: number;
    paymentMethod: string;
    paymentDate: string;
  }>;
}

interface LedgerResponse {
  ledger: {
    id: number;
    patientId: number;
    patientName: string;
    patientPhone: string;
    patientEmail: string;
    totalBilledAmount: number;
    totalPaidAmount: number;
    totalWrittenOffAmount: number;
    totalDueAmount: number;
    accountStatus: string;
    suspensionReason: string | null;
    suspendedUntil: string | null;
    lastReminderSentAt: string | null;
    createdAt: string;
    updatedAt: string;
  };
  bills: Bill[];
  recentPayments: Array<{
    id: number;
    receiptNumber: string;
    billNumber: string;
    amount: number;
    paymentMethod: string;
    paymentDate: string;
    reversed?: boolean;
    reversalReason?: string | null;
  }>;
  pendingAdjustments: any[];
  writeOffs: any[];
}

export default function PatientLedgerPage(props: { params: Promise<{ id: string }> }) {
  const params = use(props.params);
  const [data, setData] = useState<LedgerResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedBill, setExpandedBill] = useState<number | null>(null);
  const [showWriteOffModal, setShowWriteOffModal] = useState(false);
  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const [showAdjustmentModal, setShowAdjustmentModal] = useState(false);
  const [accountHealth, setAccountHealth] = useState<any>(null);
  const [collectionStatus, setCollectionStatus] = useState<any>(null);

  const fetchLedger = async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const [ledgerRes, healthRes, collectionRes] = await Promise.all([
        fetch(`/api/patient/${params.id}/ledger`),
        fetch(`/api/patient/${params.id}/account-health`),
        fetch(`/api/patient/${params.id}/collection-status`),
      ]);

      if (!ledgerRes.ok) {
        throw new Error(`HTTP ${ledgerRes.status}: ${ledgerRes.statusText}`);
      }

      const ledgerData = await ledgerRes.json();
      setData(ledgerData);

      if (healthRes.ok) {
        const healthData = await healthRes.json();
        setAccountHealth(healthData);
      }

      if (collectionRes.ok) {
        const collectionData = await collectionRes.json();
        setCollectionStatus(collectionData);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load ledger');
    } finally {
      if (isRefresh) setRefreshing(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    fetchLedger().finally(() => setLoading(false));
  }, [params.id]);

  if (loading) {
    return (
      <div className="p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-slate-300 dark:bg-slate-800 rounded w-1/3"></div>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-24 bg-slate-300 dark:bg-slate-800 rounded"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6">
        <div className="bg-red-50 dark:bg-red-950 border border-red-200 dark:border-slate-800 text-red-700 dark:text-red-300 px-4 py-3 rounded">
          <p className="font-semibold">Error Loading Ledger</p>
          <p className="text-sm">{error}</p>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="p-6">
        <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 px-4 py-3 rounded">
          <p>No ledger found for patient {params.id}</p>
        </div>
      </div>
    );
  }

  const ledger = data.ledger;
  // What discounts, waivers and write-offs took off: billed - paid - still due
  const money = (v: unknown) => Number(v) || 0;
  const takenOff = Math.max(0, Math.round((money(ledger.totalBilledAmount) - money(ledger.totalPaidAmount) - money(ledger.totalDueAmount)) * 100) / 100);
  const toPay = Math.max(0, money(ledger.totalBilledAmount) - takenOff);
  const paidPct = toPay > 0 ? Math.min(100, (money(ledger.totalPaidAmount) / toPay) * 100) : 100;
  const billTakenOff = (bill: any) => Math.max(0, Math.round((money(bill?.netAmount) - money(bill?.paidAmount) - money(bill?.dueAmount)) * 100) / 100);
  const statusColor = {
    active: 'bg-emerald-100 text-emerald-800',
    suspended: 'bg-red-100 text-red-800',
    closed: 'bg-slate-100 text-slate-800',
  };

  const billStatusBadge: Record<string, string> = {
    open: 'badge badge-warning',
    partial: 'badge badge-warning',
    settled: 'badge badge-completed',
    'written-off': 'badge badge-neutral',
    abandoned: 'badge badge-neutral',
  };
  const billStatusLabel: Record<string, string> = { open: 'Open', partial: 'Partly paid', settled: 'Paid', 'written-off': 'Written off', abandoned: 'Abandoned' };
  const billLabel = (bill: any) =>
    bill.treatmentType === 'investigation' ? 'Investigations' : bill.treatmentDescription || (bill.treatmentType === 'treatment_plan' ? 'Treatment plan' : bill.treatmentType);

  return (
    <div className="space-y-6 text-slate-900 dark:text-slate-200">
      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">{ledger.patientName} - Financial Ledger</h1>
          <p className="page-subtitle">Comprehensive financial overview and payment history</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => fetchLedger(true)}
            disabled={refreshing}
            className="btn-secondary"
          >
            <RotateCcw size={16} className={refreshing ? 'animate-spin' : ''} />
            {refreshing ? 'Refreshing...' : 'Refresh'}
          </button>
          <button
            onClick={() => setShowWriteOffModal(true)}
            className="btn-secondary text-red-700 hover:text-red-800 dark:text-red-400"
          >
            Create Write-Off
          </button>
          <span className={`badge ring-transparent capitalize ${statusColor[ledger.accountStatus as keyof typeof statusColor] || 'bg-slate-100'} dark:bg-slate-800 dark:text-slate-200`}>
            {ledger.accountStatus}
          </span>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="stat-card">
          <p className="stat-label">Total Billed</p>
          <p className="text-[22px] font-semibold tracking-tight tabular-nums text-primary-600 dark:text-primary-400 mt-2">
            {formatCurrency(Number(ledger.totalBilledAmount))}
          </p>
        </div>

        <div className="stat-card">
          <p className="stat-label">Total Paid</p>
          <p className="text-[22px] font-semibold tracking-tight tabular-nums text-emerald-600 dark:text-emerald-300 mt-2">
            {formatCurrency(Number(ledger.totalPaidAmount))}
          </p>
        </div>

        <div className="stat-card">
          <p className="stat-label">Total Due</p>
          <p className="text-[22px] font-semibold tracking-tight tabular-nums text-red-600 dark:text-red-300 mt-2">
            {formatCurrency(Number(ledger.totalDueAmount))}
          </p>
        </div>

        <div className="stat-card">
          <p className="stat-label">Discounts and write-offs</p>
          <p className="text-[22px] font-semibold tracking-tight tabular-nums text-slate-600 dark:text-slate-400 mt-2">
            {formatCurrency(takenOff)}
          </p>
          {Number(ledger.totalWrittenOffAmount) > 0 && (
            <p className="text-[11px] text-slate-400">{formatCurrency(Number(ledger.totalWrittenOffAmount))} of it written off</p>
          )}
        </div>
      </div>

      {/* Progress Bar */}
      {Number(ledger.totalBilledAmount) > 0 && (
        <div className="card">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200 mb-2">Payment Progress</p>
          <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-2 rounded-full bg-emerald-500 transition-all"
              style={{
                width: `${paidPct}%`,
              }}
            ></div>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
            {paidPct.toFixed(1)}% paid{takenOff > 0 ? ` of ${formatCurrency(toPay)} (billed ${formatCurrency(Number(ledger.totalBilledAmount))} less ${formatCurrency(takenOff)} taken off)` : ""}
          </p>
        </div>
      )}

      {/* Account Health & Collection Status */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Account Health */}
        {accountHealth && (
          <div className="card">
            <div className="flex justify-between items-start mb-4">
              <h3 className="section-title text-[15px]">Account Health</h3>
              <div className={`text-[22px] font-semibold tracking-tight tabular-nums ${accountHealth.healthScore >= 70 ? 'text-emerald-600' : accountHealth.healthScore >= 40 ? 'text-yellow-600' : 'text-red-600'}`}>
                {accountHealth.healthScore}%
              </div>
            </div>
            {accountHealth.violations.length > 0 && (
              <div className="space-y-2">
                {accountHealth.violations.map((violation: string, idx: number) => (
                  <div key={idx} className="flex items-start gap-2 p-2 bg-red-50 dark:bg-red-950 rounded">
                    <AlertCircle size={16} className="text-red-600 flex-shrink-0 mt-0.5" />
                    <p className="text-sm text-red-700 dark:text-red-300">{violation}</p>
                  </div>
                ))}
              </div>
            )}
            {accountHealth.violations.length === 0 && (
              <p className="text-sm text-emerald-600 dark:text-emerald-300">✓ Account in good standing</p>
            )}
          </div>
        )}

        {/* Collection Status */}
        {collectionStatus && (
          <div className="card">
            <div className="flex justify-between items-start mb-4">
              <h3 className="section-title text-[15px]">Collection Status</h3>
              <span className={collectionStatus.collectionAction === 'none' ? 'badge badge-completed' : collectionStatus.collectionAction === 'send-reminder' ? 'badge badge-warning' : 'badge badge-danger'}>
                {collectionStatus.collectionAction === 'none' ? 'Nothing to chase' : collectionStatus.collectionAction.replace(/-/g, ' ').replace(/^./, (c: string) => c.toUpperCase())}
              </span>
            </div>
            <p className="text-sm mb-3">{collectionStatus.reason}</p>
            {collectionStatus.requiresPaymentPlan && (
              <button
                onClick={() => setShowAdjustmentModal(true)}
                className="w-full btn-primary"
              >
                Request an adjustment
              </button>
            )}
          </div>
        )}
      </div>

      {/* Action Buttons */}
      <div className="flex gap-3">
        <button
          onClick={() => setShowPaymentForm(true)}
          className="btn-success"
        >
          Record Payment
        </button>
        <button
          onClick={() => setShowAdjustmentModal(true)}
          className="btn-primary"
        >
          Request Adjustment
        </button>
      </div>

      {/* Bills Table */}
      <div className="card p-0 overflow-hidden">
        <div className="p-6 border-b dark:border-slate-800">
          <h2 className="section-title text-[15px]">Bills ({data.bills.length})</h2>
        </div>

        {data.bills.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50 dark:bg-slate-900 border-b dark:border-slate-800">
                <tr>
                  <th className="px-6 py-2.5 text-left text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">Bill / Prescription</th>
                  <th className="px-6 py-2.5 text-left text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">Treatment</th>
                  <th className="px-6 py-2.5 text-right text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">Amount</th>
                  <th className="px-6 py-2.5 text-right text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">Paid</th>
                  <th className="px-6 py-2.5 text-right text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">Due</th>
                  <th className="px-6 py-2.5 text-center text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">Status</th>
                  <th className="px-6 py-2.5 text-center text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">Age</th>
                </tr>
              </thead>
              <PagedBody>
                {data.bills.map((bill) => (
                  <Fragment key={bill.id}>
                    <tr
                      key={bill.id}
                      className="border-b dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 cursor-pointer"
                      onClick={() => setExpandedBill(expandedBill === bill.id ? null : bill.id)}
                    >
                      <td className="px-6 py-4 text-sm text-slate-700 dark:text-slate-200">
                        <div className="space-y-1">
                          <span className="font-medium text-primary-600 dark:text-primary-400">
                            {bill.billNumber}
                          </span>
                          {bill.appointmentId && bill.prescriptionId ? (
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              Prescription: <a
                                href={`/dashboard/appointments/${bill.appointmentId}`}
                                className="text-primary-600 dark:text-primary-400 hover:underline"
                              >
                                RX-{bill.prescriptionId}
                              </a>
                            </div>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-6 py-4 text-sm text-slate-700 dark:text-slate-200">{billLabel(bill)}</td>
                      <td className="px-6 py-4 text-sm text-right font-semibold">
                        {formatCurrency(Number(bill?.netAmount || 0))}
                        {billTakenOff(bill) > 0 && (
                          <div className="text-[11px] font-normal text-slate-500" title="Discount, waiver or write-off">
                            − {formatCurrency(billTakenOff(bill))} taken off
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4 text-sm text-right font-semibold text-emerald-600">
                        {formatCurrency(Number(bill?.paidAmount || 0))}
                      </td>
                      <td className="px-6 py-4 text-sm text-right font-semibold text-red-600">
                        {formatCurrency(Number(bill?.dueAmount || 0))}
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span className={`${billStatusBadge[bill.billStatus] ?? 'badge badge-neutral'} whitespace-nowrap`}>
                          {billStatusLabel[bill.billStatus] ?? bill.billStatus}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-center text-sm text-slate-600 dark:text-slate-400">
                        {bill.daysOverdue} days
                      </td>
                    </tr>

                    {/* Expanded Row - Payment History */}
                    {expandedBill === bill.id && (
                      <tr key={`expanded-${bill.id}`} className="bg-slate-50 dark:bg-slate-900 border-b dark:border-slate-800">
                        <td colSpan={7} className="px-6 py-4">
                          <div className="space-y-3">
                            <div className="grid grid-cols-2 gap-4 mb-4">
                              <div>
                                <p className="text-sm text-slate-600 dark:text-slate-400">Subtotal</p>
                                <p className="font-semibold">{formatCurrency(Number(bill?.subtotal || 0))}</p>
                              </div>
                              <div>
                                <p className="text-sm text-slate-600 dark:text-slate-400">Discount</p>
                                <p className="font-semibold">{formatCurrency(Number(bill?.discountValue || 0))}</p>
                              </div>
                            </div>

                            {bill.recentPayments && bill.recentPayments.length > 0 && (
                              <div>
                                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2">Payment History</p>
                                <div className="space-y-2">
                                  {bill.recentPayments.map((payment, idx) => (
                                    <div
                                      key={idx}
                                      className="flex justify-between items-center p-3 bg-white dark:bg-slate-900 rounded border dark:border-slate-800"
                                    >
                                      <div>
                                        <p className="font-medium text-sm">Payment</p>
                                        <p className="text-xs text-slate-600 dark:text-slate-400">{payment?.paymentMethod || 'N/A'}</p>
                                      </div>
                                      <div className="text-right">
                                        <p className="font-semibold">{formatCurrency(Number(payment?.amount || 0))}</p>
                                        <p className="text-xs text-slate-600 dark:text-slate-400">
                                          {payment?.paymentDate ? formatDate(payment.paymentDate) : 'N/A'}
                                        </p>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </PagedBody>
            </table>
          </div>
        ) : (
          <div className="p-6 text-center text-slate-500 dark:text-slate-400">No bills found</div>
        )}
      </div>

      {/* Recent Payments */}
      {data.recentPayments && data.recentPayments.length > 0 && (
        <div className="card p-0 overflow-hidden">
          <div className="p-6 border-b dark:border-slate-800">
            <h2 className="section-title text-[15px]">Recent Payments</h2>
          </div>
          <div className="divide-y dark:divide-slate-800">
            {data.recentPayments.map((payment, idx) => (
              <div key={idx} className="p-6 flex justify-between items-center hover:bg-slate-50 dark:hover:bg-slate-900">
                <div>
                  <p className="font-semibold">{payment?.receiptNumber || 'N/A'}</p>
                  <p className="text-sm text-slate-600 dark:text-slate-400">{payment?.billNumber || 'N/A'} • {payment?.paymentMethod || 'N/A'}</p>
                  {payment.reversed && payment.reversalReason && (
                    <p className="mt-0.5 text-xs text-red-600 dark:text-red-400">Reversed: {payment.reversalReason}</p>
                  )}
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <p className={`font-bold text-lg ${payment.reversed ? "text-slate-400 line-through" : "text-emerald-600 dark:text-emerald-300"}`}>
                      +{formatCurrency(Number(payment?.amount || 0))}
                    </p>
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      {payment?.paymentDate ? formatDate(payment.paymentDate) : 'N/A'}
                    </p>
                  </div>
                  <PaymentActions paymentId={payment.id} reversed={payment.reversed} onReversed={() => fetchLedger()} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Adjustment requests waiting for an admin */}
      {data.pendingAdjustments && data.pendingAdjustments.length > 0 && (
        <div className="card p-0">
          <h3 className="px-4 pt-4 font-semibold text-slate-900 dark:text-slate-100">Adjustments waiting for approval ({data.pendingAdjustments.length})</h3>
          <AdjustmentRequests status="pending" patientId={data.ledger.patientId} refreshKey={data.pendingAdjustments.length} onChanged={() => fetchLedger(true)} />
        </div>
      )}

      {/* Write-offs */}
      {data.writeOffs && data.writeOffs.length > 0 && (
        <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6">
          <h3 className="font-semibold text-slate-900 dark:text-slate-200 mb-3">Write-offs ({data.writeOffs.length})</h3>
          <div className="space-y-2">
            {data.writeOffs.map((writeoff, idx) => (
              <div key={idx} className="flex justify-between">
                <span className="text-slate-700 dark:text-slate-400">{writeoff?.writeOffNumber || 'N/A'}: {writeoff?.reason || 'N/A'}</span>
                <span className="font-semibold text-slate-900 dark:text-slate-200">{formatCurrency(Number(writeoff?.totalAmount || 0))}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Write-Off Modal */}
      <WriteOffModal
        patientId={data.ledger.patientId}
        isOpen={showWriteOffModal}
        onClose={() => setShowWriteOffModal(false)}
        onSuccess={() => fetchLedger(true)}
      />

      {/* Payment Form Modal */}
      {showPaymentForm && (
        <PaymentForm
          patientId={data.ledger.patientId}
          onClose={() => setShowPaymentForm(false)}
          onSuccess={() => fetchLedger(true)}
        />
      )}

      {/* Adjustment Request Modal */}
      <AdjustmentRequestModal
        patientId={data.ledger.patientId}
        isOpen={showAdjustmentModal}
        onClose={() => setShowAdjustmentModal(false)}
        onSuccess={() => fetchLedger(true)}
      />
    </div>
  );
}
