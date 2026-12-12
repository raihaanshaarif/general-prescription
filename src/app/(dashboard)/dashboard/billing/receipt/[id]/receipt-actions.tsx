"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Printer } from "lucide-react";

export function ReceiptActions({ autoPrint, label = "Print receipt", backTo = "/dashboard/billing/due-collection" }: { autoPrint: boolean; label?: string; backTo?: string }) {
  const router = useRouter();
  useEffect(() => {
    if (autoPrint) {
      const t = setTimeout(() => window.print(), 400);
      return () => clearTimeout(t);
    }
  }, [autoPrint]);

  return (
    <div className="no-print mb-4 flex items-center justify-between">
      <button type="button" onClick={() => (window.history.length > 1 ? router.back() : router.push(backTo))} className="btn-ghost btn-sm">
        <ArrowLeft size={14} /> Back
      </button>
      <button type="button" onClick={() => window.print()} className="btn-primary btn-sm">
        <Printer size={14} /> {label}
      </button>
    </div>
  );
}
