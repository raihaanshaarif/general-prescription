"use client";
import { useState, useRef } from "react";
import { CircleDot, Plus } from "lucide-react";

interface Props {
  tags:      string[];
  onAdd:     (tag: string) => void;
  onRemove:  (tag: string) => void;
}

export default function GeneralTags({ tags, onAdd, onRemove }: Props) {
  const [showForm, setShowForm] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  function handleAdd() {
    const val = inputRef.current?.value.trim() ?? "";
    if (val) { onAdd(val); }
    if (inputRef.current) inputRef.current.value = "";
    setShowForm(false);
  }

  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-card">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-[14px] py-2">
        <div className="flex items-center gap-[6px] text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-600">
          <CircleDot size={12} />
          GENERAL
        </div>
        <button
          onClick={() => { setShowForm(true); setTimeout(() => inputRef.current?.focus(), 50); }}
          className="flex items-center gap-1 bg-white border border-slate-300 rounded-md px-[9px] py-[3px] text-slate-700 text-[12px] font-medium hover:bg-slate-50 transition-colors"
        >
          <Plus size={10} /> Add
        </button>
      </div>

      {/* Tags */}
      <div className="flex flex-wrap gap-[6px] px-[14px] py-3 min-h-[44px]">
        {tags.map(tag => (
          <span
            key={tag}
            className="inline-flex items-center gap-[5px] bg-slate-100 border border-slate-200 rounded px-[10px] py-1 text-[12px] text-slate-600"
          >
            {tag}
            <button
              onClick={() => onRemove(tag)}
              className="text-slate-400 hover:text-red-600 text-[13px] leading-none"
            >
              ×
            </button>
          </span>
        ))}
      </div>

      {/* Inline add form */}
      {showForm && (
        <div className="flex items-center gap-[6px] px-[14px] pb-3">
          <input
            ref={inputRef}
            type="text"
            placeholder="Enter tag name"
            className="flex-1 border border-slate-200 rounded px-2 py-[5px] text-[12px] outline-none focus:border-primary-600"
            onKeyDown={(e) => {
              if (e.key === "Enter")  handleAdd();
              if (e.key === "Escape") setShowForm(false);
            }}
          />
          <button
            onClick={handleAdd}
            className="bg-primary-600 text-white rounded px-[10px] py-[5px] text-[12px] font-semibold hover:bg-primary-700 transition-colors"
          >
            Add
          </button>
          <button
            onClick={() => setShowForm(false)}
            className="bg-slate-100 border border-slate-200 text-slate-600 rounded px-[10px] py-[5px] text-[12px] hover:bg-slate-200 transition-colors"
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}
