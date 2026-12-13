"use client";
import { PagedBody } from "@/components/pagination";

import { useState, useEffect } from "react";
import { formatDate } from "@/lib/utils";
import { Minus, Package } from "lucide-react";

interface InventoryItem {
  id: number;
  name: string;
  quantity: number;
  unit: string | null;
}

interface IssuedRecord {
  id: number;
  quantity: number;
  reason: string | null;
  issuedTo: string | null;
  createdAt: string;
  item: { name: string };
}

export default function StockIssuedPage() {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [issued, setIssued] = useState<IssuedRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: string; text: string } | null>(null);

  // Form state
  const [selectedItem, setSelectedItem] = useState("");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [issuedTo, setIssuedTo] = useState("");

  const fetchData = async () => {
    const [itemsRes, issuedRes] = await Promise.all([
      fetch("/api/inventory"),
      fetch("/api/inventory/issued"),
    ]);
    const itemsData = await itemsRes.json();
    setItems(itemsData.filter((i: any) => i.quantity > 0));
    setIssued(await issuedRes.json());
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem || !quantity) return;

    setSubmitting(true);
    setMessage(null);

    try {
      const res = await fetch("/api/inventory/issued", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemId: selectedItem,
          quantity: parseInt(quantity),
          reason: reason || null,
          issuedTo: issuedTo || null,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to issue stock");

      setMessage({ type: "success", text: `${quantity} item(s) issued successfully` });
      setSelectedItem("");
      setQuantity("");
      setReason("");
      setIssuedTo("");
      fetchData();
    } catch (err: any) {
      setMessage({ type: "error", text: err.message });
    } finally {
      setSubmitting(false);
    }
  };

  const selectedItemData = items.find((i) => i.id === parseInt(selectedItem));

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 border-[3px] border-slate-200 dark:border-slate-800 border-t-primary-600 rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="w-full space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 bg-amber-500 rounded-lg flex items-center justify-center">
          <Minus size={20} className="text-white" />
        </div>
        <div>
          <h1 className="page-title">Stock Issued</h1>
          <p className="text-sm text-slate-400 dark:text-slate-400">Record items consumed or used from stock</p>
        </div>
      </div>

      {message && (
        <div className={`px-4 py-3 rounded-lg text-sm ${
          message.type === "success"
            ? "bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-slate-800"
            : "bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-300 border border-red-200 dark:border-slate-800"
        }`}>
          {message.text}
        </div>
      )}

      {/* Issue Form */}
      <form onSubmit={handleIssue} className="card">
        <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200 mb-4">Issue from Stock</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="form-label">Item <span className="text-red-500">*</span></label>
            <select
              value={selectedItem}
              onChange={(e) => setSelectedItem(e.target.value)}
              className="form-input"
              required
            >
              <option value="">Select item...</option>
              {items.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} ({item.quantity} {item.unit || "pcs"} available)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="form-label">Quantity <span className="text-red-500">*</span></label>
            <input
              type="number"
              min="1"
              max={selectedItemData?.quantity || 999}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="form-input"
              placeholder="1"
              required
            />
            {selectedItemData && (
              <p className="text-[11px] text-slate-400 dark:text-slate-400 mt-1">
                Available: {selectedItemData.quantity} {selectedItemData.unit || "pcs"}
              </p>
            )}
          </div>
          <div>
            <label className="form-label">Reason</label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="form-input"
              placeholder="e.g. Patient treatment"
            />
          </div>
          <div>
            <label className="form-label">Issued To</label>
            <input
              type="text"
              value={issuedTo}
              onChange={(e) => setIssuedTo(e.target.value)}
              className="form-input"
              placeholder="e.g. Dr. Sarah, Room 2"
            />
          </div>
        </div>
        <div className="mt-4">
          <button type="submit" disabled={submitting || !selectedItem || !quantity} className="btn-primary">
            <Minus size={14} />
            {submitting ? "Issuing..." : "Issue from Stock"}
          </button>
        </div>
      </form>

      {/* Issued History */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/60 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Issue History</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Item</th>
                <th>Qty</th>
                <th>Reason</th>
                <th>Issued To</th>
              </tr>
            </thead>
            <PagedBody>
              {issued.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center py-12 text-slate-300 dark:text-slate-400">
                    No items issued yet
                  </td>
                </tr>
              ) : (
                issued.map((record) => (
                  <tr key={record.id}>
                    <td className="text-xs text-slate-500 dark:text-slate-400">
                      {formatDate(record.createdAt)}
                    </td>
                    <td className="font-medium text-slate-700 dark:text-slate-200">
                      {record.item.name}
                    </td>
                    <td>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-semibold bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-200">
                        -{record.quantity}
                      </span>
                    </td>
                    <td className="text-slate-600 dark:text-slate-400">{record.reason || "—"}</td>
                    <td className="text-slate-600 dark:text-slate-400">{record.issuedTo || "—"}</td>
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
