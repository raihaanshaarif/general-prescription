"use client";

import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { PrescriptionPaper } from "@/components/prescription/prescription-paper";
import type { ComponentProps } from "react";

/**
 * An earlier visit's prescription, opened from "Previous prescriptions" to view or print.
 * Only the paper: nothing here can change it.
 */
export function PrintOnlyView({ backHref, ...paper }: ComponentProps<typeof PrescriptionPaper> & { backHref: string }) {
  return (
    <div className="mx-auto max-w-[830px] space-y-3">
      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="page-title">Prescription of {paper.patient.name}</h1>
          <p className="page-subtitle">An earlier visit. Shown to view or print; it cannot be changed here.</p>
        </div>
        <div className="flex gap-2">
          <Link href={backHref} className="btn-secondary btn-sm">
            <ArrowLeft size={13} aria-hidden /> Open the visit
          </Link>
          <button type="button" onClick={() => window.print()} className="btn-primary btn-sm">
            <Printer size={13} aria-hidden /> Print
          </button>
        </div>
      </div>
      <div className="overflow-x-auto print:overflow-visible">
        <PrescriptionPaper {...paper} paperStyle={{ width: 794, margin: "0 auto" }} />
      </div>
    </div>
  );
}
