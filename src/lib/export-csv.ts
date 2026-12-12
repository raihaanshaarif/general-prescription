import { dateKey } from "@/lib/clinic-time";

/**
 * Export data as CSV file download
 */
export function exportToCSV(
  data: Record<string, any>[],
  filename: string,
  columns?: { key: string; label: string }[]
) {
  if (data.length === 0) return;

  const cols = columns || Object.keys(data[0]).map((k) => ({ key: k, label: k }));

  // Header row
  const header = cols.map((c) => `"${c.label}"`).join(",");

  // Data rows
  const rows = data.map((row) =>
    cols
      .map((c) => {
        const val = row[c.key];
        if (val === null || val === undefined) return '""';
        let str = String(val).replace(/"/g, '""');
        // A cell starting with = + - @ would run as a formula in Excel
        if (/^[=+\-@]/.test(str) && typeof val !== "number") str = `'${str}`;
        return `"${str}"`;
      })
      .join(",")
  );

  const csv = [header, ...rows].join("\n");
  // The byte-order mark makes Excel read Bangla text as UTF-8
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = `${filename}-${dateKey()}.csv`;
  link.click();

  URL.revokeObjectURL(url);
}
