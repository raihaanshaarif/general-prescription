"use client";

import { useState } from "react";
import { CalendarClock } from "lucide-react";

export type PackageOption = {
  id: number;
  name: string;
  price: number;
  durationUnit: string;
  durationValue: number | null;
  maxChambers: number | null;
  maxUsers: number | null;
  maxPatients: number | null;
  allFeatures: boolean;
  features: string[];
  isTrial: boolean;
  isActive: boolean;
};

export type SubscriptionRow = {
  id: number;
  packageName: string;
  price: number;
  startDate: string;
  endDate: string | null;
  kind: string;
  note: string | null;
  createdAt: string;
};

export const durationLabel = (p: { durationUnit: string; durationValue: number | null }) => {
  if (p.durationUnit === "lifetime") return "Lifetime";
  const n = p.durationValue ?? 0;
  if (p.durationUnit === "months") return n === 12 ? "1 year" : n % 12 === 0 ? `${n / 12} years` : `${n} month${n === 1 ? "" : "s"}`;
  return `${n} day${n === 1 ? "" : "s"}`;
};
export const limitText = (n: number | null) => (n === null ? "Unlimited" : String(n));
const taka = (n: number) => `৳${n.toLocaleString("en-IN")}`;
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "Never");
const KIND: Record<string, string> = { new: "New", renewal: "Renewal", change: "Package change", trial: "Trial", legacy: "Before packages" };

/** The clinic's package: apply one (new, renew, change) and see what it has had before. */
export function SubscriptionPanel({
  clinicId,
  expiryDate,
  packages,
  history,
  usage,
  onDone,
}: {
  clinicId: number;
  expiryDate: string | null;
  packages: PackageOption[];
  history: SubscriptionRow[];
  usage: { chambers: number; users: number; patients: number };
  onDone: (message: string) => void;
}) {
  const offered = packages.filter((p) => p.isActive);
  const [f, setF] = useState({ packageId: offered[0] ? String(offered[0].id) : "", start: expiryDate ? "renew" : "now", startDate: "", price: "", note: "", invoice: true });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pkg = packages.find((p) => String(p.id) === f.packageId);
  const over = pkg
    ? [
        pkg.maxChambers !== null && usage.chambers > pkg.maxChambers && `${usage.chambers} chambers (package allows ${pkg.maxChambers})`,
        pkg.maxUsers !== null && usage.users > pkg.maxUsers && `${usage.users} active users (allows ${pkg.maxUsers})`,
        pkg.maxPatients !== null && usage.patients > pkg.maxPatients && `${usage.patients} patients (allows ${pkg.maxPatients})`,
      ].filter(Boolean)
    : [];

  const apply = async () => {
    setBusy(true);
    setError("");
    const res = await fetch(`/api/superadmin/licenses/${clinicId}/subscription`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        packageId: Number(f.packageId),
        start: f.start,
        startDate: f.start === "date" ? f.startDate : undefined,
        price: f.price === "" ? null : Number(f.price),
        note: f.note || null,
        invoice: f.invoice,
      }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(data.error || "Could not apply the package");
    const bill = data.invoice
      ? ` Invoice INV-${String(data.invoice.invoiceNo).padStart(4, "0")} for ${taka(data.invoice.total)} issued${data.invoice.paid > 0 ? `, ${taka(data.invoice.paid)} paid from credit` : ""}.`
      : "";
    onDone(`${data.packageName} applied: ${day(data.startDate)} to ${day(data.endDate)}.${bill}`);
  };

  return (
    <div className="space-y-3">
      <h4 className="flex items-center gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-200">
        <CalendarClock size={14} /> Package
      </h4>
      {offered.length === 0 ? (
        <p className="text-sm text-slate-400">
          No packages yet. <a href="/superadmin/packages" className="text-primary-700 hover:underline">Create one</a>.
        </p>
      ) : (
        <div className="space-y-3 rounded-lg border border-slate-200 p-4 dark:border-slate-800">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div>
              <label className="form-label">Package</label>
              <select className="form-input" value={f.packageId} onChange={(e) => setF({ ...f, packageId: e.target.value })}>
                {offered.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} · {durationLabel(p)} · {taka(p.price)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="form-label">Starts</label>
              <select className="form-input" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })}>
                {expiryDate && <option value="renew">After the current end ({day(expiryDate)})</option>}
                <option value="now">Today</option>
                <option value="date">On a date...</option>
              </select>
              {f.start === "date" && <input type="date" className="form-input mt-1" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} />}
            </div>
            <div>
              <label className="form-label">Price for this clinic</label>
              <input type="number" min="0" className="form-input" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} placeholder={pkg ? `${taka(pkg.price)} (package price)` : ""} />
            </div>
          </div>
          {pkg && (
            <p className="text-xs text-slate-500">
              {durationLabel(pkg)} · chambers {limitText(pkg.maxChambers)} · users {limitText(pkg.maxUsers)} · patients {limitText(pkg.maxPatients)} ·{" "}
              {pkg.allFeatures ? "all features" : pkg.features.length ? pkg.features.join(", ") : "core features only"}
            </p>
          )}
          {over.length > 0 && (
            <p className="text-xs text-amber-700 dark:text-amber-300">
              The clinic already has {over.join(", ")}. Nothing is removed; it just can&apos;t add more.
            </p>
          )}
          <input className="form-input" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Note (optional): discount agreed..." />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={f.invoice} onChange={(e) => setF({ ...f, invoice: e.target.checked })} />
            Issue an invoice for it (record the payment on the Billing page)
          </label>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex justify-end">
            <button type="button" className="btn-primary" disabled={busy || !f.packageId || (f.start === "date" && !f.startDate)} onClick={apply}>
              {busy ? "Applying..." : "Apply package"}
            </button>
          </div>
        </div>
      )}

      {history.length > 0 && (
        <table className="w-full text-[13px]">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-slate-400">
              <th className="py-1">Package</th>
              <th className="py-1">Period</th>
              <th className="py-1 text-right">Price</th>
              <th className="py-1">Type</th>
            </tr>
          </thead>
          <tbody>
            {history.map((h) => (
              <tr key={h.id} className="border-t border-slate-100 dark:border-slate-800">
                <td className="py-1.5">{h.packageName}{h.note && <div className="text-[11px] text-slate-400">{h.note}</div>}</td>
                <td className="py-1.5 whitespace-nowrap">{day(h.startDate)} – {day(h.endDate)}</td>
                <td className="py-1.5 text-right">{taka(h.price)}</td>
                <td className="py-1.5 text-slate-500">{KIND[h.kind] ?? h.kind}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
