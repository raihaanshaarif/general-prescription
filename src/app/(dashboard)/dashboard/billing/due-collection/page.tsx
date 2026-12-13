"use client";
import { PagedBody } from "@/components/pagination";

import { useState, useEffect } from "react";
import Link from "next/link";
import { formatCurrency, formatDate } from "@/lib/utils";
import { DollarSign, CheckCircle, AlertCircle, TrendingDown, Eye, Plus, Wallet, CreditCard, Banknote, Smartphone, Activity } from "lucide-react";
import { PaymentForm } from "@/components/ledger/PaymentForm";
import { PaymentActions } from "@/components/payment-actions";
import { motion, type Variants } from "motion/react";

const springTransition = {
  type: "spring" as const,
  stiffness: 300,
  damping: 25,
};

const staggerContainer: Variants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.08,
      delayChildren: 0.1,
    },
  },
};

const fadeInUp: Variants = {
  hidden: { opacity: 0, y: 20, scale: 0.96 },
  show: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: springTransition,
  },
};

interface Patient {
  id: number;
  patientNo: number;
  name: string;
  phone: string;
}

interface Bill {
  id: number;
  billNumber: string;
  appointmentId: number | null;
  prescriptionId: number | null;
  treatmentType: string;
  subtotal: number;
  discountType: string;
  discountValue: number;
  netAmount: number;
  paidAmount: number;
  dueAmount: number;
  createdAt: string;
}

interface Transaction {
  id: number;
  amount: number;
  paymentMethod: string;
  paymentDate: string;
  bill: { billNumber: string; patient: { id: number; patientNo: number; name: string } };
  reversedAt?: string | null;
}

export default function DueCollectionPage() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [selectedPatient, setSelectedPatient] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [showDropdown, setShowDropdown] = useState(false);
  const [bills, setBills] = useState<Bill[]>([]);
  const [collectAmount, setCollectAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("Cash");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: string; text: string } | null>(null);
  const [recentCollections, setRecentCollections] = useState<Transaction[]>([]);
  const [ledgerInfo, setLedgerInfo] = useState<any>(null);
  const [ledgerHealth, setLedgerHealth] = useState<any>(null);
  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const [collectionSearch, setCollectionSearch] = useState("");

  // Recent collections filtered by patient name, PIDN or bill number
  const collectionTerm = collectionSearch.trim().toLowerCase();
  const collectionPidn = collectionTerm.match(/^(?:pidn[-\s]?)?(\d+)$/)?.[1];
  const shownCollections = collectionTerm
    ? recentCollections.filter((t) => {
        const patient = t.bill?.patient;
        if (collectionPidn && patient && String(patient.patientNo) === collectionPidn) return true;
        return (
          (patient?.name || "").toLowerCase().includes(collectionTerm) ||
          (t.bill?.billNumber || "").toLowerCase().includes(collectionTerm)
        );
      })
    : recentCollections;

  // Search patients on the server as the user types (the API returns at most 50 matches).
  useEffect(() => {
    if (!searchQuery.trim()) {
      setPatients([]);
      return;
    }
    const t = setTimeout(() => {
      // After picking a patient the box reads "Name (PIDN-12)"; search that patient by ID
      const picked = searchQuery.match(/\(PIDN-(\d+)\)\s*$/i);
      const term = picked ? `PIDN-${picked[1]}` : searchQuery.trim();
      fetch(`/api/patients?q=${encodeURIComponent(term)}`)
        .then((r) => r.json())
        .then(setPatients)
        .catch(() => setPatients([]));
    }, 250);
    return () => clearTimeout(t);
  }, [searchQuery]);

  useEffect(() => {
    // Fetch recent transactions
    fetch("/api/billing/transactions")
      .then((r) => r.json())
      .then(setRecentCollections)
      .catch(() => {});
  }, []);

  // Fetch bills when patient is selected
  useEffect(() => {
    if (!selectedPatient) {
      setBills([]);
      setLedgerInfo(null);
      setLedgerHealth(null);
      return;
    }

    // Fetch ledger info
    Promise.all([
      fetch(`/api/patient/${selectedPatient}/ledger`),
      fetch(`/api/patient/${selectedPatient}/account-health`),
    ])
      .then(([ledgerRes, healthRes]) => {
        if (ledgerRes.ok) {
          ledgerRes.json().then((data) => {
            setLedgerInfo(data);
            const withDues = (data.bills || [])
              .filter((b: Bill) => (b.dueAmount || 0) > 0)
              .sort(
                (a: Bill, b: Bill) =>
                  new Date(a.createdAt).getTime() -
                  new Date(b.createdAt).getTime()
              );
            setBills(withDues);
          });
        }
        if (healthRes.ok) {
          healthRes.json().then(setLedgerHealth);
        }
      })
      .catch(console.error);
  }, [selectedPatient]);

  // Refresh all patient data after payment
  const refreshPatientData = async () => {
    if (!selectedPatient) return;

    try {
      const [ledgerRes, healthRes] = await Promise.all([
        fetch(`/api/patient/${selectedPatient}/ledger`),
        fetch(`/api/patient/${selectedPatient}/account-health`),
      ]);

      if (ledgerRes.ok) {
        const ledgerData = await ledgerRes.json();
        setLedgerInfo(ledgerData);
        const withDues = (ledgerData.bills || [])
          .filter((b: Bill) => (b.dueAmount || 0) > 0)
          .sort((a: Bill, b: Bill) =>
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
          );
        setBills(withDues);
      }

      if (healthRes.ok) {
        const healthData = await healthRes.json();
        setLedgerHealth(healthData);
      }
    } catch (err) {
      console.error("Error refreshing patient data:", err);
    }
  };

  const totalDue = bills.reduce((sum, b) => sum + (b.dueAmount || 0), 0);

  const handleCollect = async () => {
    if (!selectedPatient || !collectAmount || parseFloat(collectAmount) <= 0) {
      setMessage({ type: "error", text: "Please select a patient and enter a valid amount" });
      return;
    }

    if (parseFloat(collectAmount) > totalDue) {
      setMessage({ type: "error", text: `Amount exceeds total due (${formatCurrency(totalDue)})` });
      return;
    }

    setLoading(true);
    setMessage(null);

    try {
      const res = await fetch("/api/billing/collect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patientId: selectedPatient,
          amount: parseFloat(collectAmount),
          paymentMethod,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to collect payment");
      }

      setMessage({
        type: "success",
        text: `Collected ${formatCurrency(parseFloat(collectAmount))} successfully. Applied to ${data.transactions.length} bill(s). Remaining due: ${formatCurrency(data.remainingDue)}`,
      });

      setCollectAmount("");

      // Refresh all data including ledger and health
      await refreshPatientData();

      // Refresh recent collections
      fetch("/api/billing/transactions")
        .then((r) => r.json())
        .then(setRecentCollections)
        .catch(() => {});
    } catch (err: any) {
      setMessage({ type: "error", text: err.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* ─── Header ─── */}
      <motion.section
        initial="hidden"
        animate="show"
        variants={staggerContainer}
      >
        <motion.div variants={fadeInUp} className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <h1 className="page-title">
              Due Collection
            </h1>
            <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-1">
              Collect pending payments from patients
            </p>
          </div>
        </motion.div>
      </motion.section>

      {message && (
        <div
          className={`px-4 py-3 rounded-lg text-sm flex items-center gap-2 ${
            message.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-slate-800"
              : "bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-300 border border-red-200 dark:border-slate-800"
          }`}
        >
          {message.type === "success" && <CheckCircle size={16} />}
          {message.text}
        </div>
      )}

      <div className="bento-card-premium p-6 space-y-6 overflow-visible">
        {/* Patient search */}
        <div className="relative">
          <label className="form-label">Search Patient</label>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setShowDropdown(true);
              if (!e.target.value) {
                setSelectedPatient("");
                setBills([]);
              }
            }}
            onFocus={() => setShowDropdown(true)}
            onBlur={() => setTimeout(() => setShowDropdown(false), 150)}
            className="form-input"
            placeholder="Search by name, patient ID (PIDN-12) or phone..."
          />
          {showDropdown && searchQuery && (
            <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-lg max-h-60 overflow-y-auto">
              {patients
                .slice(0, 10)
                .map((p) => (
                  <button
                    key={p.id}
                    onMouseDown={() => {
                      setSelectedPatient(p.id.toString());
                      setSearchQuery(`${p.name} (PIDN-${p.patientNo})`);
                      setShowDropdown(false);
                    }}
                    className="w-full text-left px-4 py-2 hover:bg-slate-50 dark:hover:bg-slate-900 border-b border-slate-100 dark:border-slate-800 last:border-b-0"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate">
                          {p.name}
                          <span className="ml-2 whitespace-nowrap font-mono text-[12px] font-semibold text-primary-700 dark:text-primary-400">
                            PIDN-{p.patientNo}
                          </span>
                        </div>
                        {p.phone && (
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {p.phone}
                          </div>
                        )}
                      </div>
                    </div>
                  </button>
                ))}
              {patients.length === 0 && (
                <div className="px-4 py-3 text-sm text-slate-400 dark:text-slate-400 text-center">
                  No patients found
                </div>
              )}
            </div>
          )}
        </div>

        {/* Ledger Stats & Health */}
        {selectedPatient && ledgerInfo && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Financial Summary */}
            <div className="bg-gradient-to-br from-primary-50 to-primary-100 dark:from-primary-950 dark:to-slate-900 rounded-lg p-4 border border-primary-200 dark:border-slate-800">
              <div className="flex justify-between items-start mb-3">
                <h3 className="font-semibold text-primary-900 dark:text-slate-200">Financial Summary</h3>
                <div className="flex gap-2">
                  <button
                    onClick={() => setShowPaymentForm(true)}
                    className="flex items-center gap-1 px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-xs font-medium transition"
                  >
                    <Plus size={14} />
                    Record Payment
                  </button>
                  <Link href={`/dashboard/patients/${selectedPatient}/ledger`} target="_blank">
                    <button className="flex items-center gap-1 px-2 py-1 bg-primary-600 hover:bg-primary-700 text-white rounded text-xs font-medium transition">
                      <Eye size={14} />
                      View Ledger
                    </button>
                  </Link>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-primary-700 dark:text-slate-400 text-xs">Total Billed</p>
                  <p className="font-bold text-primary-900 dark:text-slate-200">{formatCurrency(ledgerInfo.ledger?.totalBilledAmount || 0)}</p>
                </div>
                <div>
                  <p className="text-primary-700 dark:text-slate-400 text-xs">Total Paid</p>
                  <p className="font-bold text-emerald-600 dark:text-emerald-300">{formatCurrency(ledgerInfo.ledger?.totalPaidAmount || 0)}</p>
                </div>
                <div>
                  <p className="text-primary-700 dark:text-slate-400 text-xs">Total Due</p>
                  <p className="font-bold text-red-600 dark:text-red-300">{formatCurrency(ledgerInfo.ledger?.totalDueAmount || 0)}</p>
                </div>
                <div>
                  <p className="text-primary-700 dark:text-slate-400 text-xs">Written Off</p>
                  <p className="font-bold text-slate-600 dark:text-slate-400">{formatCurrency(ledgerInfo.ledger?.totalWrittenOffAmount || 0)}</p>
                </div>
              </div>
            </div>

            {/* Account Health */}
            {ledgerHealth && (
              <div className={`rounded-lg p-4 border-2 ${ledgerHealth.healthScore >= 70 ? 'bg-emerald-50 dark:bg-emerald-950 border-emerald-200 dark:border-slate-800' : ledgerHealth.healthScore >= 40 ? 'bg-yellow-50 dark:bg-amber-500/10 border-yellow-200 dark:border-slate-800' : 'bg-red-50 dark:bg-red-950 border-red-200 dark:border-slate-800'}`}>
                <div className="flex justify-between items-start mb-3">
                  <h3 className={`font-semibold ${ledgerHealth.healthScore >= 70 ? 'text-emerald-900 dark:text-emerald-200' : ledgerHealth.healthScore >= 40 ? 'text-yellow-900 dark:text-yellow-200' : 'text-red-900 dark:text-red-200'}`}>
                    Account Health
                  </h3>
                  <div className={`text-[20px] font-semibold tracking-tight tabular-nums ${ledgerHealth.healthScore >= 70 ? 'text-emerald-600 dark:text-emerald-300' : ledgerHealth.healthScore >= 40 ? 'text-yellow-600 dark:text-yellow-300' : 'text-red-600 dark:text-red-300'}`}>
                    {ledgerHealth.healthScore}%
                  </div>
                </div>
                {ledgerHealth.violations && ledgerHealth.violations.length > 0 ? (
                  <div className="space-y-1">
                    {ledgerHealth.violations.slice(0, 3).map((violation: string, idx: number) => (
                      <div key={idx} className="flex items-start gap-2 text-xs">
                        <AlertCircle size={12} className="flex-shrink-0 mt-0.5" />
                        <span>{violation}</span>
                      </div>
                    ))}
                    {ledgerHealth.violations.length > 3 && (
                      <p className="text-xs font-semibold mt-1">+{ledgerHealth.violations.length - 3} more issues</p>
                    )}
                  </div>
                ) : (
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">✓ In good standing</p>
                )}
              </div>
            )}
          </div>
        )}

        {/* Bills breakdown */}
        {selectedPatient && (
          <>
            {bills.length === 0 ? (
              <div className="text-center py-6 text-slate-400 dark:text-slate-400 text-sm">
                No outstanding dues for this patient
              </div>
            ) : (
              <>
                <div className="table-container">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Bill</th>
                        <th>Type</th>
                        <th>Date</th>
                        <th>Total</th>
                        <th>Discount</th>
                        <th>Paid</th>
                        <th>Due</th>
                      </tr>
                    </thead>
                    <PagedBody>
                      {bills.map((bill) => (
                        <tr key={bill.id}>
                          <td className="font-medium text-slate-700 dark:text-slate-200">
                            <div className="space-y-1">
                              <div>{bill.billNumber}</div>
                              {bill.appointmentId && bill.prescriptionId ? (
                                <Link
                                  href={`/dashboard/appointments/${bill.appointmentId}`}
                                  className="text-xs text-primary-600 dark:text-primary-400 hover:underline"
                                >
                                  RX-{bill.prescriptionId}
                                </Link>
                              ) : null}
                            </div>
                          </td>
                          <td>
                            <span className="badge bg-slate-100 text-slate-700 dark:bg-slate-900 dark:text-slate-200 capitalize text-xs">
                                {bill.treatmentType.replace("_", " ")}
                            </span>
                          </td>
                          <td className="text-slate-500 dark:text-slate-400 text-xs">
                            {formatDate(bill.createdAt)}
                          </td>
                          <td>{formatCurrency(bill.netAmount)}</td>
                          <td>{formatCurrency(bill.discountValue || 0)}</td>
                          <td className="text-emerald-600 dark:text-emerald-300">
                            {formatCurrency(bill.paidAmount)}
                          </td>
                          <td className="text-red-600 dark:text-red-300 font-bold">
                            {formatCurrency(bill.dueAmount)}
                          </td>
                        </tr>
                      ))}
                    </PagedBody>
                    <tfoot>
                      <tr className="bg-slate-50 dark:bg-slate-900 font-bold">
                        <td colSpan={6} className="text-right px-4 py-3">
                          Total Due:
                        </td>
                        <td className="text-red-600 dark:text-red-300 px-4 py-3">
                          {formatCurrency(totalDue)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* Collection form */}
                <div className="bg-slate-50 dark:bg-slate-900 rounded-lg p-4">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="form-label">Collect Amount</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max={totalDue}
                        value={collectAmount}
                        onChange={(e) => setCollectAmount(e.target.value)}
                        className="form-input"
                        placeholder="Enter amount..."
                      />
                    </div>
                    <div>
                      <label className="form-label">Payment Method</label>
                      <select
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value)}
                        className="form-input"
                      >
                        <option value="Cash">Cash</option>
                        <option value="Card">Credit / Debit Card, POS</option>
                        <option value="MobileBanking">Mobile Banking</option>
                      </select>
                    </div>
                    <div className="flex items-end">
                      <button
                        onClick={handleCollect}
                        disabled={loading || !collectAmount}
                        className="btn-primary w-full flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        <DollarSign size={16} />
                        {loading ? "Processing..." : "Collect Payment"}
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-3">
                    Payment will be applied to the oldest bill first (FIFO). Partial payments are supported.
                  </p>
                </div>
              </>
            )}
          </>
        )}
      </div>

      {/* Recent Collections */}
      {recentCollections.length > 0 && (
        <div className="card">
          <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <h3 className="text-lg font-semibold text-slate-800 dark:text-slate-200">
              Recent Collections
            </h3>
            <input
              type="search"
              value={collectionSearch}
              onChange={(e) => setCollectionSearch(e.target.value)}
              placeholder="Search by name, PIDN or bill..."
              aria-label="Search recent collections"
              className="form-input sm:w-72"
            />
          </div>
          <div className="table-container">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Patient</th>
                  <th>Patient ID</th>
                  <th>Bill</th>
                  <th>Amount</th>
                  <th>Method</th>
                  <th></th>
                </tr>
              </thead>
              <PagedBody>
                {shownCollections.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-slate-400">
                      No collections match this search
                    </td>
                  </tr>
                )}
                {shownCollections.map((t) => (
                  <tr key={t.id}>
                    <td className="text-xs text-slate-500 dark:text-slate-400">
                      {formatDate(t.paymentDate)}
                    </td>
                    <td>{t.bill?.patient?.name || "—"}</td>
                    <td>
                      {t.bill?.patient?.id ? (
                        <span className="whitespace-nowrap font-mono text-[12px] font-semibold text-primary-700 dark:text-primary-400">
                          PIDN-{t.bill.patient.patientNo}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="font-medium text-xs">
                      {t.bill?.billNumber || "—"}
                    </td>
                    <td className={`font-medium ${t.reversedAt ? "text-slate-400 line-through" : "text-emerald-600 dark:text-emerald-300"}`}>
                      {formatCurrency(t.amount)}
                    </td>
                    <td>
                      <span className="badge bg-slate-100 text-slate-600 dark:bg-slate-900 dark:text-slate-200 text-xs">
                        {t.paymentMethod === "MobileBanking"
                          ? "Mobile"
                          : t.paymentMethod}
                      </span>
                    </td>
                    <td className="text-right">
                      <PaymentActions
                        paymentId={t.id}
                        reversed={!!t.reversedAt}
                        onReversed={() => {
                          fetch("/api/billing/transactions").then((r) => r.json()).then(setRecentCollections).catch(() => {});
                          refreshPatientData();
                        }}
                        compact
                      />
                    </td>
                  </tr>
                ))}
              </PagedBody>
            </table>
          </div>
        </div>
      )}

      {/* Payment Form Modal */}
      {showPaymentForm && selectedPatient && (
        <PaymentForm
          patientId={parseInt(selectedPatient)}
          onClose={() => setShowPaymentForm(false)}
          onSuccess={() => {
            setShowPaymentForm(false);
            refreshPatientData();
          }}
        />
      )}
    </div>
  );
}
