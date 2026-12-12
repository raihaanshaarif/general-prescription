"use client";
import { PagedBody } from "@/components/pagination";

import { useState, useEffect } from "react";
import { Plus, Trash2, Pill } from "lucide-react";
import type { ItemScope } from "@/lib/shared-lists";
import { useListAccess, scopeLabel } from "@/components/settings/use-list-access";

interface Medicine {
  id: number;
  name: string;
  genericName: string | null;
  company: string | null;
  scope?: ItemScope;
  canEdit?: boolean;
}

export default function MedicinesPage() {
  const [items, setItems] = useState<Medicine[]>([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState("");
  const [newGeneric, setNewGeneric] = useState("");
  const [newCompany, setNewCompany] = useState("");
  const [search, setSearch] = useState("");
  const access = useListAccess("medicines");

  const fetchItems = async () => {
    const res = await fetch("/api/settings/medicines");
    setItems(await res.json());
    setLoading(false);
  };

  useEffect(() => {
    fetchItems();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;

    const res = await fetch("/api/settings/medicines", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newName.trim(),
        genericName: newGeneric.trim() || null,
        company: newCompany.trim() || null,
      }),
    });
    if (!res.ok) {
      alert((await res.json().catch(() => null))?.error || "Could not add this medicine");
      return;
    }

    setNewName("");
    setNewGeneric("");
    setNewCompany("");
    fetchItems();
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Delete this medicine?")) return;
    await fetch(`/api/settings/medicines?id=${id}`, { method: "DELETE" });
    fetchItems();
  };

  const filtered = items.filter(
    (m) =>
      m.name.toLowerCase().includes(search.toLowerCase()) ||
      (m.genericName && m.genericName.toLowerCase().includes(search.toLowerCase())) ||
      (m.company && m.company.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="w-full space-y-6">
      <div>
        <h1 className="page-title">Medicines</h1>
        <p className="text-sm text-slate-400 dark:text-slate-400 mt-0.5">
          Manage medicine database with brand name, generic name, and company
        </p>
      </div>

      {/* Add form: the super admin adds to the shared list; a clinic adds its own private medicines */}
      {access.canAdd && (
      <form onSubmit={handleAdd} className="card">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="form-label">Medicine Name <span className="text-red-500">*</span></label>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="form-input"
              placeholder="e.g. Amoxicillin 500mg"
              required
            />
          </div>
          <div>
            <label className="form-label">Generic Name</label>
            <input
              type="text"
              value={newGeneric}
              onChange={(e) => setNewGeneric(e.target.value)}
              className="form-input"
              placeholder="e.g. Amoxicillin"
            />
          </div>
          <div>
            <label className="form-label">Company</label>
            <input
              type="text"
              value={newCompany}
              onChange={(e) => setNewCompany(e.target.value)}
              className="form-input"
              placeholder="e.g. Square Pharma"
            />
          </div>
        </div>
        <div className="mt-3">
          <button type="submit" className="btn-primary">
            <Plus size={15} />
            Add Medicine
          </button>
        </div>
      </form>
      )}

      {/* Search */}
      <div className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2">
        <Pill size={16} className="text-slate-400 dark:text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="bg-transparent border-none outline-none flex-1 text-sm text-slate-800 dark:text-slate-200"
          placeholder="Search by name, generic, or company..."
        />
        <span className="text-xs text-slate-400 dark:text-slate-400">{filtered.length} items</span>
      </div>

      {/* List */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/60 dark:border-slate-800 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-slate-400 dark:text-slate-400">Loading...</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-slate-400 dark:text-slate-400">
            {search ? "No medicines match your search" : "No medicines added yet"}
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Medicine Name</th>
                <th>Generic Name</th>
                <th>Company</th>
                <th></th>
              </tr>
            </thead>
            <PagedBody>
              {filtered.map((m) => (
                <tr key={m.id}>
                  <td className="font-medium text-slate-700 dark:text-slate-200">
                    {m.name}
                    {scopeLabel(m.scope) && <span className="ml-2 badge bg-primary-50 text-primary-700">{scopeLabel(m.scope)}</span>}
                  </td>
                  <td className="text-slate-500 dark:text-slate-400">{m.genericName || "—"}</td>
                  <td className="text-slate-500 dark:text-slate-400">{m.company || "—"}</td>
                  <td>
                    {m.canEdit !== false && (
                    <button
                      onClick={() => handleDelete(m.id)}
                      className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950 rounded-lg transition-colors"
                    >
                      <Trash2 size={14} />
                    </button>
                    )}
                  </td>
                </tr>
              ))}
            </PagedBody>
          </table>
        )}
      </div>
    </div>
  );
}
