"use client";

import { useState, useEffect } from "react";
import { Plus, Trash2, FileText, Pill, MessageSquare, Save } from "lucide-react";

interface Template {
  id: number;
  name: string;
  type: string;
  medicines: any[];
  suggestions: any[];
}

export default function PrescriptionTemplatesPage() {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"medicine" | "advice">("medicine");
  const [newName, setNewName] = useState("");

  const fetchTemplates = async () => {
    const res = await fetch("/api/prescription-templates");
    setTemplates(await res.json());
    setLoading(false);
  };

  useEffect(() => {
    fetchTemplates();
  }, []);

  const handleCreate = async () => {
    if (!newName.trim()) return;
    await fetch("/api/prescription-templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newName,
        type: tab,
        medicines: tab === "medicine" ? [] : null,
        suggestions: tab === "advice" ? [] : null,
      }),
    });
    setNewName("");
    fetchTemplates();
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Delete this template?")) return;
    await fetch(`/api/prescription-templates?id=${id}`, { method: "DELETE" });
    fetchTemplates();
  };

  const filtered = templates.filter((t) => t.type === tab);

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="page-title">Prescription Templates</h1>
        <p className="text-sm text-slate-400 mt-0.5">
          Create reusable medicine and advice sets for common conditions
        </p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-slate-100 p-1 rounded-lg w-fit">
        <button
          onClick={() => setTab("medicine")}
          className={`flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-md transition-colors ${
            tab === "medicine"
              ? "bg-white text-slate-800 shadow-sm"
              : "text-slate-500 hover:text-slate-700"
          }`}
        >
          <Pill size={14} />
          Medicine Templates
        </button>
        <button
          onClick={() => setTab("advice")}
          className={`flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-md transition-colors ${
            tab === "advice"
              ? "bg-white text-slate-800 shadow-sm"
              : "text-slate-500 hover:text-slate-700"
          }`}
        >
          <MessageSquare size={14} />
          Advice Templates
        </button>
      </div>

      {/* Create */}
      <div className="card">
        <div className="flex gap-3">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleCreate()}
            className="form-input flex-1"
            placeholder={
              tab === "medicine"
                ? "e.g. Post-Extraction Kit, RCT Follow-up, Scaling Aftercare"
                : "e.g. Post-Surgery Advice, Oral Hygiene Set, Braces Care"
            }
          />
          <button onClick={handleCreate} className="btn-primary">
            <Plus size={15} />
            Create
          </button>
        </div>
        <p className="text-xs text-slate-400 mt-2">
          {tab === "medicine"
            ? "Create a template, then use 'Save Current as Template' from the prescription editor to fill it with medicines."
            : "Create a template, then use 'Save Current as Template' from the prescription editor to fill it with advice items."}
        </p>
      </div>

      {/* List */}
      {loading ? (
        <div className="text-center py-8 text-slate-400">Loading...</div>
      ) : filtered.length === 0 ? (
        <div className="card text-center py-10">
          {tab === "medicine" ? (
            <Pill size={28} className="mx-auto text-slate-300 mb-2" />
          ) : (
            <MessageSquare size={28} className="mx-auto text-slate-300 mb-2" />
          )}
          <p className="text-sm text-slate-400">
            No {tab} templates yet. Create one above.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((t) => (
            <div key={t.id} className="card flex items-center justify-between py-3">
              <div className="flex items-center gap-3">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                  tab === "medicine" ? "bg-primary-50" : "bg-emerald-50"
                }`}>
                  {tab === "medicine" ? (
                    <Pill size={14} className="text-primary-600" />
                  ) : (
                    <MessageSquare size={14} className="text-emerald-600" />
                  )}
                </div>
                <div>
                  <p className="font-medium text-slate-700">{t.name}</p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {tab === "medicine"
                      ? `${t.medicines?.length || 0} medicines`
                      : `${t.suggestions?.length || 0} advice items`}
                  </p>
                </div>
              </div>
              <button
                onClick={() => handleDelete(t.id)}
                className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
