"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Plus, Building2, Star, Edit, Trash2, Users } from "lucide-react";

interface Chamber {
  id: number;
  name: string;
  address: string | null;
  phone: string | null;
  isDefault: boolean;
  _count?: { doctorChambers: number; appointments: number };
}

export default function ChambersListPage() {
  const [chambers, setChambers] = useState<Chamber[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchChambers = async () => {
    const res = await fetch("/api/chambers");
    setChambers(await res.json());
    setLoading(false);
  };

  useEffect(() => {
    fetchChambers();
  }, []);

  const handleDelete = async (id: number) => {
    if (!confirm("Delete this chamber? Only a chamber with no appointments can be deleted.")) return;
    const res = await fetch(`/api/chambers/${id}`, { method: "DELETE" });
    if (!res.ok) {
      alert((await res.json().catch(() => null))?.error || "Could not delete this chamber");
      return;
    }
    fetchChambers();
  };

  const handleSetDefault = async (id: number) => {
    await fetch(`/api/chambers/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isDefault: true }),
    });
    fetchChambers();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 border-[3px] border-slate-200 border-t-primary-600 rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="w-full space-y-6">
      <div className="page-header">
        <div>
          <h1 className="page-title">Chambers</h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Manage clinic locations and their print layouts
          </p>
        </div>
        <Link href="/dashboard/settings/chambers/add" className="btn-primary">
          <Plus size={15} />
          Add Chamber
        </Link>
      </div>

      {chambers.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200/60 p-12 text-center">
          <Building2 size={36} className="mx-auto text-slate-300 mb-3" />
          <p className="text-sm text-slate-400 mb-4">No chambers yet</p>
          <Link href="/dashboard/settings/chambers/add" className="btn-primary">
            <Plus size={15} />
            Create First Chamber
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {chambers.map((c) => (
            <div
              key={c.id}
              className="bg-white rounded-xl border border-slate-200/60 p-5 hover:shadow-md transition-shadow"
            >
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-primary-50 rounded-lg flex items-center justify-center">
                    <Building2 size={18} className="text-primary-600" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-slate-800">{c.name}</h3>
                      {c.isDefault && (
                        <span className="badge bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-500/20">
                          <Star size={10} className="mr-1" /> Default
                        </span>
                      )}
                    </div>
                    {c.address && (
                      <p className="text-xs text-slate-500 mt-0.5">{c.address}</p>
                    )}
                  </div>
                </div>
              </div>

              {c.phone && (
                <p className="text-xs text-slate-500 mb-3">📞 {c.phone}</p>
              )}

              <div className="flex items-center gap-3 text-xs text-slate-500 mb-4 pb-4 border-b border-slate-100">
                <span className="flex items-center gap-1">
                  <Users size={12} /> {c._count?.doctorChambers || 0} doctors
                </span>
                <span className="text-slate-300">·</span>
                <span>{c._count?.appointments || 0} appointments</span>
              </div>

              <div className="flex gap-2">
                <Link
                  href={`/dashboard/settings/chambers/${c.id}`}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
                >
                  <Edit size={12} />
                  Edit
                </Link>
                {!c.isDefault && (
                  <button
                    onClick={() => handleSetDefault(c.id)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-700 bg-amber-50 hover:bg-amber-100 rounded-lg transition-colors"
                  >
                    <Star size={12} />
                    Set Default
                  </button>
                )}
                <button
                  onClick={() => handleDelete(c.id)}
                  className="inline-flex items-center justify-center px-2 py-1.5 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
