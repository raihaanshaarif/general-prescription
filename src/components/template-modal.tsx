"use client";

import { useState, useEffect } from "react";
import { X, Pill, MessageSquare, Check, Trash2 } from "lucide-react";

interface Template {
  id: number;
  name: string;
  type: string;
  medicines: any[];
  suggestions: any[];
}

interface TemplateModalProps {
  type: "medicine" | "advice";
  onSelect: (items: any[]) => void;
  onClose: () => void;
}

export function TemplateModal({ type, onSelect, onClose }: TemplateModalProps) {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Template | null>(null);

  useEffect(() => {
    fetch(`/api/prescription-templates?type=${type}`)
      .then((r) => r.json())
      .then((data) => {
        setTemplates(data);
        setLoading(false);
      });
  }, [type]);

  const handleLoad = () => {
    if (!selected) return;
    const items = type === "medicine" ? selected.medicines : selected.suggestions;
    onSelect(items || []);
    onClose();
  };

  const handleDelete = async (templateId: number) => {
    if (!confirm("Delete this saved template?")) return;

    try {
      const response = await fetch(`/api/prescription-templates?id=${templateId}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        throw new Error("Failed to delete template");
      }

      setTemplates((prev) => prev.filter((item) => item.id !== templateId));
      setSelected((prev) => (prev?.id === templateId ? null : prev));
    } catch (error) {
      console.error("Delete template error:", error);
      alert("Unable to delete template right now.");
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white dark:bg-slate-800 rounded-xl shadow-popover max-w-lg w-full max-h-[80vh] flex flex-col animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2">
            {type === "medicine" ? (
              <Pill size={16} className="text-primary-600" />
            ) : (
              <MessageSquare size={16} className="text-emerald-600" />
            )}
            <h3 className="text-sm font-semibold text-slate-800">
              Load {type === "medicine" ? "Medicine" : "Advice"} Template
            </h3>
          </div>
          <button onClick={onClose} className="p-1.5 hover:bg-slate-100 rounded-lg transition-colors">
            <X size={16} className="text-slate-400" />
          </button>
        </div>

        {/* Template list */}
        <div className="flex-1 overflow-y-auto p-4">
          {loading ? (
            <div className="text-center py-8 text-slate-400 text-sm">Loading templates...</div>
          ) : templates.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-sm text-slate-400 mb-1">No templates found</p>
              <p className="text-xs text-slate-300">
                Create templates in Settings → Rx Templates
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {templates.map((t) => (
                <div
                  key={t.id}
                  className={`rounded-xl border p-3 transition-all ${
                    selected?.id === t.id
                      ? "border-primary-500 bg-primary-50 ring-1 ring-primary-500/20"
                      : "border-slate-200 hover:border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelected(t)}
                    className="w-full text-left"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-slate-700">{t.name}</span>
                      {selected?.id === t.id && (
                        <Check size={14} className="text-primary-600" />
                      )}
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {type === "medicine"
                        ? `${t.medicines?.length || 0} medicines`
                        : `${t.suggestions?.length || 0} advice items`}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(t.id)}
                    className="mt-2 inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-medium text-red-600 hover:bg-red-100"
                  >
                    <Trash2 size={12} />
                    Delete
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Preview of selected template */}
        {selected && (
          <div className="border-t border-slate-100 px-5 py-3 max-h-[200px] overflow-y-auto bg-slate-50/50">
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide mb-2">
              Preview: {selected.name}
            </p>
            {type === "medicine" && selected.medicines && (
              <ul className="space-y-1">
                {selected.medicines.map((med: any, i: number) => (
                  <li key={i} className="text-xs text-slate-600 flex items-center gap-2">
                    <span className="w-1 h-1 bg-primary-400 rounded-full flex-shrink-0" />
                    <span>
                      {med.dosage_type && <span className="text-slate-400">[{med.dosage_type}] </span>}
                      <span className="font-medium">{med.name}</span>
                      {med.dose && <span className="text-slate-400"> — {med.dose}</span>}
                      {med.duration && <span className="text-slate-400"> ({med.duration})</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {type === "advice" && selected.suggestions && (
              <ul className="space-y-1">
                {selected.suggestions.map((s: any, i: number) => (
                  <li key={i} className="text-xs text-slate-600 flex items-center gap-2">
                    <span className="w-1 h-1 bg-emerald-400 rounded-full flex-shrink-0" />
                    <span>
                      {s.type && <span className="text-slate-400">[{s.type}] </span>}
                      {s.name}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-slate-100">
          <button onClick={onClose} className="btn-secondary text-sm py-1.5">
            Cancel
          </button>
          <button
            onClick={handleLoad}
            disabled={!selected}
            className="btn-primary text-sm py-1.5 disabled:opacity-40"
          >
            Load Selected
          </button>
        </div>
      </div>
    </div>
  );
}
