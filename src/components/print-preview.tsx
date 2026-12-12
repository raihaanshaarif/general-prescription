"use client";

import { useState } from "react";
import { Printer, X, Maximize2 } from "lucide-react";

interface PrintPreviewProps {
  children: React.ReactNode;
  trigger?: React.ReactNode;
}

/**
 * Wraps content in a print preview modal.
 * Shows a full-screen preview before printing.
 */
export function PrintPreview({ children, trigger }: PrintPreviewProps) {
  const [open, setOpen] = useState(false);

  const handlePrint = () => {
    setOpen(false);
    // Small delay to let modal close before print dialog
    setTimeout(() => window.print(), 100);
  };

  return (
    <>
      {/* Trigger button */}
      {trigger ? (
        <div onClick={() => setOpen(true)}>{trigger}</div>
      ) : (
        <button
          onClick={() => setOpen(true)}
          className="btn-secondary text-sm"
        >
          <Printer size={14} />
          Preview & Print
        </button>
      )}

      {/* Preview modal */}
      {open && (
        <div className="fixed inset-0 z-[150] bg-slate-900/80 backdrop-blur-sm flex flex-col">
          {/* Toolbar */}
          <div className="flex items-center justify-between px-6 py-3 bg-white/95 border-b border-slate-200">
            <div className="flex items-center gap-3">
              <Maximize2 size={16} className="text-slate-400" />
              <span className="text-sm font-medium text-slate-700">Print Preview</span>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={handlePrint} className="btn-primary text-sm py-1.5">
                <Printer size={14} />
                Print
              </button>
              <button
                onClick={() => setOpen(false)}
                className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <X size={16} className="text-slate-500" />
              </button>
            </div>
          </div>

          {/* Preview content */}
          <div className="flex-1 overflow-auto p-8 flex justify-center">
            <div className="bg-white shadow-popover rounded-lg max-w-[210mm] w-full">
              {children}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
