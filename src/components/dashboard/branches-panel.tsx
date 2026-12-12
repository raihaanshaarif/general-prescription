"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, ChevronDown, ChevronUp } from "lucide-react";
import { taka } from "@/components/dashboard/amounts";
import type { BranchComparison } from "@/lib/branch-comparison";

/**
 * Side-by-side view of the branches a person is responsible for. An admin also
 * assigns each branch's owner here; an owner sees only their own branches.
 */
export function BranchesPanel({ data, showExpenses = true }: { data: BranchComparison; /** Expenses belong to the Finance feature */ showExpenses?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState<number | null>(null);
  const [saving, setSaving] = useState<number | null>(null);
  const [error, setError] = useState("");

  const assign = async (chamberId: number, ownerId: string) => {
    setSaving(chamberId);
    setError("");
    const res = await fetch(`/api/chambers/${chamberId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ownerId: ownerId ? Number(ownerId) : null }),
    });
    setSaving(null);
    if (!res.ok) {
      setError((await res.json().catch(() => null))?.error || "Could not change the owner");
      return;
    }
    router.refresh();
  };

  const several = data.branches.length > 1;
  const total = (k: "patientsToday" | "collectedToday" | "collectedMonth" | "expensesMonth" | "outstanding") =>
    data.branches.reduce((s, b) => s + b[k], 0);

  const allCollected = total("collectedMonth");
  const TILES = [
    "bg-primary-50 text-primary-800 dark:bg-primary-500/10 dark:text-primary-300",
    "bg-indigo-50 text-indigo-800 dark:bg-indigo-500/10 dark:text-indigo-300",
    "bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300",
  ];

  return (
    <section aria-labelledby="branches-heading">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3 px-1">
        <h2 id="branches-heading" className="card-title">
          {data.canAssign ? "Branches" : several ? "Your branches" : "Your branch"}
        </h2>
        <p className="text-[13px] text-slate-500 dark:text-slate-400">
          {data.monthLabel}
          {several &&
            <>
              {" "}· all branches: {total("patientsToday")} patients today, {taka(total("collectedToday"))} collected today, {taka(allCollected)} this month,{" "}
              {showExpenses && <>{taka(total("expensesMonth"))} expenses, </>}
              {taka(total("outstanding"))} dues
            </>}
          {data.canAssign && " · pick the owner of each branch; a doctor can own several"}
        </p>
      </div>
      {error && <p className="mb-3 px-1 text-sm text-red-600">{error}</p>}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,280px),1fr))] gap-4">
        {data.branches.map((b, i) => {
          const net = b.collectedMonth - b.expensesMonth;
          const share = allCollected > 0 ? Math.round((b.collectedMonth / allCollected) * 100) : 0;
          return (
            <div key={b.id} className="card px-4 py-3.5">
              <div className="flex items-center gap-3">
                <span className={`flex h-8 w-8 flex-none items-center justify-center rounded-[10px] ${TILES[i % TILES.length]}`}>
                  <Building2 size={16} aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-[15px] font-bold text-slate-900 dark:text-slate-50">{b.name}</p>
                  {data.canAssign ? (
                    <label className="mt-0.5 flex items-center gap-1.5 text-[12px] text-slate-500">
                      Owner
                      <select
                        aria-label={`Owner of ${b.name}`}
                        className="form-input h-7 min-w-0 flex-1 rounded-lg py-0 pl-2 text-[12px]"
                        value={b.ownerId ?? ""}
                        disabled={saving === b.id}
                        onChange={(e) => assign(b.id, e.target.value)}
                      >
                        <option value="">No owner</option>
                        {data.owners.map((o) => (
                          <option key={o.id} value={o.id}>{o.name}</option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <p className="text-[12px] text-slate-500">Owner · {b.ownerName || "No owner"}</p>
                  )}
                </div>
                <span className="whitespace-nowrap rounded-full bg-slate-100 px-2.5 py-1 text-[12px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {b.patientsToday} today
                </span>
              </div>
              <dl className={`mt-3 grid gap-3 ${showExpenses ? "grid-cols-3" : "grid-cols-2"}`}>
                <div>
                  <dt className="text-[12px] text-slate-500">Collected</dt>
                  <dd className="font-display text-[16px] font-bold text-slate-900 tabular dark:text-slate-50">{taka(b.collectedMonth)}</dd>
                  <dd className="text-[11px] text-slate-500">today {taka(b.collectedToday)}</dd>
                </div>
                {showExpenses && (
                  <div>
                    <dt className="text-[12px] text-slate-500">Expenses</dt>
                    <dd className="font-display text-[16px] font-bold text-slate-900 tabular dark:text-slate-50">{taka(b.expensesMonth)}</dd>
                    <dd className={`text-[11px] ${net >= 0 ? "text-slate-500" : "text-rose-600"}`}>net {taka(net)}</dd>
                  </div>
                )}
                <div>
                  <dt className="text-[12px] text-slate-500">Dues</dt>
                  <dd className="font-display text-[16px] font-bold text-rose-700 tabular dark:text-rose-300">{taka(b.outstanding)}</dd>
                </div>
              </dl>
              {several && (
                <div className="mt-2.5 flex items-center gap-2.5">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div className="h-full rounded-full bg-gradient-to-r from-primary-400 to-primary-700" style={{ width: `${share}%` }} />
                  </div>
                  <span className="whitespace-nowrap text-[12px] font-semibold text-slate-600 dark:text-slate-300">{share}% of collections</span>
                </div>
              )}
              {b.doctors.length > 0 && (
                <div className="mt-2.5 border-t border-dashed border-slate-200 pt-3 dark:border-slate-700">
                  <button
                    type="button"
                    className="flex w-full items-center justify-between text-[12px] font-semibold text-primary-700 hover:text-primary-900 dark:text-primary-300"
                    aria-expanded={open === b.id}
                    onClick={() => setOpen(open === b.id ? null : b.id)}
                  >
                    {b.doctors.length} doctor{b.doctors.length === 1 ? "" : "s"} this month
                    {open === b.id ? <ChevronUp size={14} aria-hidden /> : <ChevronDown size={14} aria-hidden />}
                  </button>
                  {open === b.id && (
                    <ul className="mt-2 space-y-1.5">
                      {b.doctors.map((d) => (
                        <li key={d.id} className="flex items-center justify-between gap-2 text-[12.5px]">
                          <span className="truncate text-slate-700 dark:text-slate-300">{d.name}</span>
                          <span className="whitespace-nowrap text-slate-500">
                            {d.patientsMonth} visit{d.patientsMonth === 1 ? "" : "s"} · <b className="font-semibold text-slate-900 dark:text-slate-100">{taka(d.collectedMonth)}</b>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
