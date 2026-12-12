"use client";
import { useEffect, useRef, useState } from "react";
import { X, StickyNote } from "lucide-react";

interface Props {
  title: string;
  current: string;
  onSave: (note: string) => void;
  onClose: () => void;
}

export default function TreatmentNoteModal({ title, current, onSave, onClose }: Props) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);

  useEffect(() => {
    function handler(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onClose]);

  function handleSave() {
    const val = textareaRef.current?.value.trim() ?? "";
    if (!val) {
      setError("Note is required.");
      textareaRef.current?.focus();
      return;
    }
    onSave(val);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 bg-black/45 flex items-center justify-center z-[1000] p-4"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        className="bg-white rounded-[8px] shadow-[0_8px_32px_rgba(0,0,0,0.18)] w-full max-w-[420px] flex flex-col overflow-hidden"
        role="dialog"
        aria-modal
        aria-label={`Note for ${title}`}
      >
        <div className="flex items-center justify-between px-4 pt-[14px] pb-3 border-b border-slate-200">
          <div className="flex items-center gap-[7px] text-[13px] font-semibold text-slate-700">
            <StickyNote size={14} className="text-amber-600" />
            Note — <strong>{title}</strong>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 text-[20px] leading-none flex items-center"
          >
            <X size={18} />
          </button>
        </div>

        <div className="px-4 py-[14px]">
          <textarea
            ref={textareaRef}
            defaultValue={current}
            rows={4}
            placeholder="Add a note..."
            className="w-full border border-slate-200 rounded-[5px] px-[10px] py-[9px] text-[13px] text-slate-700 resize-y outline-none leading-relaxed transition-shadow placeholder:text-slate-400 focus:border-primary-600 focus:shadow-[0_0_0_2px_rgba(42,155,188,0.15)]"
          />
          {error && (
            <div className="text-[11px] text-red-600 mt-2">
              {error}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 px-4 pb-[14px] pt-[10px] border-t border-slate-200">
          <button
            onClick={onClose}
            className="bg-slate-100 border border-slate-200 rounded-[5px] px-[14px] py-[6px] text-[12px] font-semibold text-slate-600 hover:bg-slate-200 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="bg-primary-600 rounded-[5px] px-4 py-[6px] text-[12px] font-semibold text-white hover:bg-primary-700 transition-colors"
          >
            Save note
          </button>
        </div>
      </div>
    </div>
  );
}
