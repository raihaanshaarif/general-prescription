"use client";

import { useRef, useState } from "react";
import { Upload } from "lucide-react";
import { CsvReader } from "@/lib/csv-stream";

/**
 * Import a CSV into a shared list (super admin). Names come from the column headed "name" (or
 * the first column); a column headed "category" or "group" gives each name its group. Names
 * already in the list are not added again, but take the file's group. Lists kept in both
 * languages also read a "language" column (English or Bangla).
 */
export function ImportNames({ entity, onDone, withLanguage = false }: { entity: string; onDone: () => void; withLanguage?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (file: File) => {
    setBusy(true);
    setMsg(null);
    try {
      const reader = new CsvReader();
      const rows = [...reader.feed(await file.text()), ...reader.end()].filter((r) => r.some((c) => c.trim()));
      if (!rows.length) throw new Error("The file is empty");
      const heading = rows[0].map((c) => c.trim().toLowerCase());
      const named = heading.indexOf("name");
      // A first row that is a heading ("name", "chief complaint"...) is not a complaint
      const hasHeading = named >= 0 || /^(chief )?complaints?$|^item$|^title$/.test(heading[0]);
      const col = named >= 0 ? named : 0;
      const groupCol = heading.findIndex((h) => h === "category" || h === "group" || h === "type");
      const languageCol = heading.indexOf("language");
      const list = rows
        .slice(hasHeading ? 1 : 0)
        .map((r) => ({
          name: r[col] ?? "",
          category: groupCol >= 0 ? r[groupCol] ?? "" : "",
          ...(languageCol >= 0 ? { language: r[languageCol] ?? "" } : {}),
        }))
        .filter((r) => r.name.trim());
      const res = await fetch(`/api/settings/${entity}/import`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rows: list }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          d.error ||
            (res.status === 404
              ? "The server doesn't have the import yet: wait for the new version to finish deploying, then try again."
              : `Could not import the file (server answered ${res.status}).`)
        );
      }
      setMsg({ ok: true, text: `${d.added} added${d.updated ? `, ${d.updated} moved to the file's group` : ""}${d.skipped ? `, ${d.skipped} already in the list` : ""}.` });
      onDone();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
    setBusy(false);
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      <input ref={input} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) run(f); }} />
      <button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={() => input.current?.click()}>
        <Upload size={14} /> {busy ? "Importing..." : "Import CSV"}
      </button>
      <span className="text-[12px] text-slate-500">
        {withLanguage
          ? <>Columns: &quot;name&quot;, &quot;language&quot; (English or Bangla; empty means the language it is written in){entity === "suggestions" ? <> and &quot;category&quot; for the advice group</> : null}. Names already here are not added twice.</>
          : <>Columns: &quot;name&quot; and, if you want groups, &quot;category&quot;. Names already here are not added twice.</>}
      </span>
      {msg && <span className={`w-full text-sm ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>{msg.text}</span>}
    </div>
  );
}
