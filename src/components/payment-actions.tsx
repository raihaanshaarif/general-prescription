"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import { Printer, Undo2 } from "lucide-react";

/**
 * "Receipt" and "Reverse" for one payment. Reverse is shown to doctors and
 * admins only, and asks for a reason; the server enforces both rules too.
 */
export function PaymentActions({
  paymentId,
  reversed,
  onReversed,
  compact,
}: {
  paymentId: number;
  reversed?: boolean;
  onReversed?: () => void;
  compact?: boolean;
}) {
  const { data: session } = useSession();
  const canReverse = ["admin", "superadmin", "doctor"].includes((session?.user as any)?.userType);
  const [busy, setBusy] = useState(false);

  const reverse = async () => {
    const reason = window.prompt("Why is this payment being reversed? (recorded by mistake, wrong amount, refunded...)");
    if (reason === null) return;
    if (reason.trim().length < 3) {
      window.alert("Please give a reason");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/payments/${paymentId}/reverse`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        window.alert(data?.error || "Could not reverse the payment");
        return;
      }
      onReversed?.();
    } finally {
      setBusy(false);
    }
  };

  const size = compact ? 12 : 14;
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      <a
        href={`/dashboard/billing/receipt/${paymentId}?print=1`}
        target="_blank"
        rel="noreferrer"
        className={`btn-ghost ${compact ? "btn-sm px-1.5" : "btn-sm"}`}
        title="Print money receipt"
      >
        <Printer size={size} /> {compact ? "" : "Receipt"}
      </a>
      {canReverse && !reversed && (
        <button
          type="button"
          onClick={reverse}
          disabled={busy}
          className={`btn-ghost ${compact ? "btn-sm px-1.5" : "btn-sm"} text-red-600 hover:text-red-700 disabled:opacity-50`}
          title="Reverse this payment"
        >
          <Undo2 size={size} /> {compact ? "" : busy ? "Reversing..." : "Reverse"}
        </button>
      )}
      {reversed && <span className="badge badge-danger">Reversed</span>}
    </span>
  );
}
