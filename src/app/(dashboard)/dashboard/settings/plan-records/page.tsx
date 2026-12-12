"use client";

import { useState, useEffect } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useListAccess } from "@/components/settings/use-list-access";

interface Item {
  id: number;
  name: string;
  type: string;
}

export default function PlanRecordsPage() {
  const [items, setItems] = useState<Item[]>([]);
  const [newPlan, setNewPlan] = useState("");
  const [newRecord, setNewRecord] = useState("");
  const [loading, setLoading] = useState(true);
  const access = useListAccess("treatment-plan-records-sets");

  const fetchItems = async () => {
    const res = await fetch("/api/settings/treatment-plan-records-sets");
    const data = await res.json();
    setItems(data);
    setLoading(false);
  };

  useEffect(() => {
    fetchItems();
  }, []);

  const handleAdd = async (name: string, type: string) => {
    if (!name.trim()) return;
    const res = await fetch("/api/settings/treatment-plan-records-sets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim(), type }),
    });
    if (!res.ok) {
      alert((await res.json().catch(() => null))?.error || "Could not add this item");
      return;
    }
    if (type === "plan") setNewPlan("");
    else setNewRecord("");
    fetchItems();
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Delete this item?")) return;
    await fetch(`/api/settings/treatment-plan-records-sets?id=${id}`, {
      method: "DELETE",
    });
    fetchItems();
  };

  const plans = items.filter((i) => i.type === "plan");
  const records = items.filter((i) => i.type === "record");

  if (loading) return <div className="text-center py-8 text-slate-400 dark:text-slate-400">Loading...</div>;

  return (
    <div className="w-full space-y-6">
      <h1 className="page-title">Plan & Records Settings</h1>
      {access.readOnlyNote && (
        <p className="text-[13px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-3">{access.readOnlyNote}</p>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Plans */}
        <div>
          <h3 className="text-lg font-semibold text-slate-700 dark:text-slate-200 mb-3">Plans</h3>
          {access.canAdd && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAdd(newPlan, "plan");
            }}
            className="card mb-3"
          >
            <div className="flex gap-2">
              <input
                type="text"
                value={newPlan}
                onChange={(e) => setNewPlan(e.target.value)}
                className="form-input flex-1"
                placeholder="Add new plan..."
              />
              <button type="submit" className="btn-primary flex items-center gap-1">
                <Plus size={16} /> Add
              </button>
            </div>
          </form>
          )}
          <div className="card p-0">
            {plans.length === 0 ? (
              <div className="p-6 text-center text-slate-400 dark:text-slate-400 text-sm">No plans added</div>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {plans.map((item) => (
                  <li key={item.id} className="flex items-center justify-between px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-900">
                    <span className="text-sm">{item.name}</span>
                    {access.manageShared && (
                    <button onClick={() => handleDelete(item.id)} className="p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950 rounded">
                      <Trash2 size={14} />
                    </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Records */}
        <div>
          <h3 className="text-lg font-semibold text-slate-700 dark:text-slate-200 mb-3">Records</h3>
          {access.canAdd && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAdd(newRecord, "record");
            }}
            className="card mb-3"
          >
            <div className="flex gap-2">
              <input
                type="text"
                value={newRecord}
                onChange={(e) => setNewRecord(e.target.value)}
                className="form-input flex-1"
                placeholder="Add new record..."
              />
              <button type="submit" className="btn-primary flex items-center gap-1">
                <Plus size={16} /> Add
              </button>
            </div>
          </form>
          )}
          <div className="card p-0">
            {records.length === 0 ? (
              <div className="p-6 text-center text-slate-400 dark:text-slate-400 text-sm">No records added</div>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {records.map((item) => (
                  <li key={item.id} className="flex items-center justify-between px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-900">
                    <span className="text-sm">{item.name}</span>
                    {access.manageShared && (
                    <button onClick={() => handleDelete(item.id)} className="p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950 rounded">
                      <Trash2 size={14} />
                    </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
