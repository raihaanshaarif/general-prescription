"use client";

import { createContext, useContext, useState, useCallback } from "react";
import { AlertTriangle } from "lucide-react";

interface ConfirmOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "default";
}

interface ConfirmContextType {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const ConfirmContext = createContext<ConfirmContextType>({
  confirm: () => Promise.resolve(false),
});

export function useConfirm() {
  return useContext(ConfirmContext);
}

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [dialog, setDialog] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null);

  const confirm = useCallback((options: ConfirmOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      setDialog({ ...options, resolve });
    });
  }, []);

  const handleConfirm = () => {
    dialog?.resolve(true);
    setDialog(null);
  };

  const handleCancel = () => {
    dialog?.resolve(false);
    setDialog(null);
  };

  return (
    <ConfirmContext.Provider value={{ confirm }}>
      {children}

      {/* Dialog overlay */}
      {dialog && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={handleCancel} />
          <div className="relative bg-white dark:bg-slate-800 rounded-xl shadow-popover max-w-sm w-full p-6 animate-in zoom-in-95 duration-150">
            <div className="flex items-start gap-4">
              <div className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 ${
                dialog.variant === "danger" ? "bg-red-100" : "bg-amber-100"
              }`}>
                <AlertTriangle size={18} className={
                  dialog.variant === "danger" ? "text-red-600" : "text-amber-600"
                } />
              </div>
              <div className="flex-1">
                <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  {dialog.title || "Confirm Action"}
                </h3>
                <p className="mt-1 whitespace-pre-line text-sm text-slate-500 dark:text-slate-400">
                  {dialog.message}
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-6">
              <button
                onClick={handleCancel}
                className="btn-secondary text-sm py-1.5"
              >
                {dialog.cancelLabel || "Cancel"}
              </button>
              <button
                onClick={handleConfirm}
                className={`text-sm py-1.5 px-4 rounded-lg font-medium transition-colors ${
                  dialog.variant === "danger"
                    ? "bg-red-600 hover:bg-red-700 text-white"
                    : "bg-primary-600 hover:bg-primary-700 text-white"
                }`}
              >
                {dialog.confirmLabel || "Confirm"}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  );
}
