"use client";

import { createContext, useContext } from "react";
import { formatCurrency } from "@/lib/utils";

/** True while the user has chosen to hide money figures on the dashboard. */
export const AmountsHidden = createContext(false);
export const useAmountsHidden = () => useContext(AmountsHidden);

/** A money figure. Blurred, and skipped by screen readers, while amounts are hidden. */
export function Amt({ children }: { children: React.ReactNode }) {
  const hidden = useAmountsHidden();
  if (!hidden) return <>{children}</>;
  return (
    <>
      <span className="amount-blur" aria-hidden>
        {children}
      </span>
      <span className="sr-only">hidden</span>
    </>
  );
}

/** ৳ amount as a figure that can be hidden */
export const taka = (amount: number) => <Amt>{formatCurrency(amount)}</Amt>;
