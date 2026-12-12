"use client";

import { Download, Printer } from "lucide-react";
import { exportToCSV } from "@/lib/export-csv";

/** Export the report's rows as a CSV file (opens in Excel), or print it. */
export function ReportExport({
  rows,
  columns,
  filename,
}: {
  rows: Record<string, string | number | null>[];
  columns: { key: string; label: string }[];
  filename: string;
}) {
  return (
    <div className="no-print flex gap-2">
      <button type="button" onClick={() => exportToCSV(rows, filename, columns)} disabled={rows.length === 0} className="btn-secondary btn-sm disabled:opacity-50">
        <Download size={14} /> Export CSV
      </button>
      <button type="button" onClick={() => window.print()} className="btn-secondary btn-sm">
        <Printer size={14} /> Print
      </button>
    </div>
  );
}
