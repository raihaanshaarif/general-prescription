"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Pill, Upload } from "lucide-react";
import { DrugDetails } from "@/components/medicine-db/drug-details";

type Import = { id: number; fileName: string | null; status: string; rowCount: number; error: string | null; createdAt: string; finishedAt: string | null };
type Status = { current: (Import & { generics: number; manufacturers: number }) | null; latest: Import | null };
type Row = { id: number; brandName: string; fullName: string; genericName: string; strength: string; dosageForm: string; manufacturer: string; priceBdt: string; packSize: string };

const PIECE = 4 * 1024 * 1024;
const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** The medicine database every clinic reads: import the file, and check what is loaded. */
export default function MedicineDatabasePage() {
  const { data: session } = useSession();
  const router = useRouter();
  const user = session?.user as { userType?: string } | undefined;
  const [status, setStatus] = useState<Status | null>(null);
  const [step, setStep] = useState("");
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [generic, setGeneric] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [openId, setOpenId] = useState<number | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const r = await fetch("/api/superadmin/medicine-db");
    if (!r.ok) return null;
    const s: Status = await r.json();
    setStatus(s);
    return s;
  }, []);
  useEffect(() => {
    if (!user) return;
    if (user.userType !== "superadmin") return router.push("/dashboard");
    load();
  }, [user, router, load]);

  // While the server loads the file, show how far it is
  const running = status?.latest?.status === "running";
  useEffect(() => {
    if (!running) return;
    const t = setInterval(load, 2000);
    return () => clearInterval(t);
  }, [running, load]);

  useEffect(() => {
    const t = setTimeout(async () => {
      const url = generic ? `/api/medicine-db?generic=${encodeURIComponent(generic)}` : q.trim() ? `/api/medicine-db?q=${encodeURIComponent(q)}&take=50` : "";
      if (!url) return setRows([]);
      const r = await fetch(url);
      if (r.ok) setRows(await r.json());
    }, 250);
    return () => clearTimeout(t);
  }, [q, generic, status?.current?.id]);

  const importFile = async (file: File) => {
    setError("");
    if (status?.current && !window.confirm(`Replace the ${status.current.rowCount.toLocaleString("en-IN")} medicines loaded now with ${file.name}?`)) return;
    try {
      // Sent compressed (about a sixth of the size) and in pieces, so a large file gets through
      let data: Blob = file;
      if (!/\.gz$/i.test(file.name)) {
        setStep("Preparing the file...");
        data = await new Response(file.stream().pipeThrough(new CompressionStream("gzip"))).blob();
      }
      const start = await fetch("/api/superadmin/medicine-db", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fileName: file.name }) });
      const started = await start.json();
      if (!start.ok) throw new Error(started.error || "Could not start the import");
      for (let offset = 0; offset < data.size; offset += PIECE) {
        setStep(`Sending the file... ${Math.round((offset / data.size) * 100)}%`);
        let sent = false;
        for (let attempt = 0; attempt < 3 && !sent; attempt++) {
          const r = await fetch(`/api/superadmin/medicine-db/${started.id}?offset=${offset}`, { method: "PUT", body: data.slice(offset, offset + PIECE) }).catch(() => null);
          sent = !!r?.ok;
          if (!sent && attempt === 2) throw new Error((await r?.json().catch(() => null))?.error || "The file could not be sent. Check the connection and try again.");
        }
      }
      const go = await fetch(`/api/superadmin/medicine-db/${started.id}`, { method: "POST" });
      if (!go.ok) throw new Error((await go.json().catch(() => null))?.error || "Could not start loading the file");
      setStep("");
      await load();
    } catch (e) {
      setStep("");
      setError((e as Error).message);
    }
  };

  if (!status) return <div className="py-20 text-center text-slate-400">Loading...</div>;
  const { current, latest } = status;
  const busy = !!step || running;

  return (
    <div className="w-full space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-600"><Pill size={20} className="text-white" /></div>
          <div>
            <h1 className="page-title">Medicine Database</h1>
            <p className="text-sm text-slate-400">Every clinic and doctor searches this list. Only you can change it, by importing a file.</p>
          </div>
        </div>
        <input ref={fileInput} type="file" accept=".csv,.gz" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) importFile(f); }} />
        <button className="btn-primary" disabled={busy} onClick={() => fileInput.current?.click()}><Upload size={15} /> Import file</button>
      </div>

      {(step || running) && (
        <div className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-800 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-200">
          {step || `Loading the medicines... ${latest!.rowCount.toLocaleString("en-IN")} so far. The current list stays in use until it finishes. You can leave this page.`}
        </div>
      )}
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {latest?.status === "failed" && !busy && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          The import of {latest.fileName ?? "the file"} on {when(latest.createdAt)} did not go through: {latest.error} {current ? "The earlier list is still in use." : ""}
        </div>
      )}

      <div className="card text-sm">
        {current ? (
          <p>
            <strong>{current.rowCount.toLocaleString("en-IN")} medicines</strong> loaded · {current.generics.toLocaleString("en-IN")} generics · {current.manufacturers.toLocaleString("en-IN")} manufacturers
            <span className="block text-[12px] text-slate-500">From {current.fileName ?? "a file"}, imported {when(current.finishedAt ?? current.createdAt)}. Importing a newer file replaces the whole list.</span>
          </p>
        ) : (
          <p className="text-slate-500">Nothing loaded yet. Import the medicine file (CSV) to begin. It needs the same 21 columns as the DIMS brands file.</p>
        )}
      </div>

      {current && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <input className="form-input max-w-md" value={q} onChange={(e) => { setQ(e.target.value); setGeneric(""); }} placeholder="Search: brand, generic, strength, maker" aria-label="Search the medicine database" />
            {generic && (
              <span className="badge badge-info">
                All brands of {generic} ({rows.length}) <button type="button" className="ml-1" onClick={() => setGeneric("")} aria-label="Clear">×</button>
              </span>
            )}
          </div>
          {openId && <DrugDetails id={openId} onClose={() => setOpenId(null)} onSameGeneric={(g) => { setGeneric(g); setOpenId(null); }} />}
          {rows.length > 0 && (
            <div className="card overflow-x-auto p-0">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400 dark:border-slate-800">
                    <th className="px-4 py-2">Medicine</th><th className="px-4 py-2">Generic</th><th className="px-4 py-2">Manufacturer</th><th className="px-4 py-2">Pack</th><th className="px-4 py-2 text-right">Price (৳)</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="cursor-pointer border-b border-slate-50 hover:bg-slate-50 dark:border-slate-900 dark:hover:bg-slate-900" onClick={() => setOpenId(r.id)}>
                      <td className="px-4 py-2 font-medium">{r.fullName}</td>
                      <td className="px-4 py-2">
                        <button type="button" className="text-left text-primary-700 hover:underline dark:text-primary-300" onClick={(e) => { e.stopPropagation(); setGeneric(r.genericName); setOpenId(null); }}>{r.genericName}</button>
                      </td>
                      <td className="px-4 py-2 text-slate-600 dark:text-slate-300">{r.manufacturer}</td>
                      <td className="px-4 py-2 text-slate-500">{r.packSize}</td>
                      <td className="px-4 py-2 text-right">{r.priceBdt}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {rows.length === 0 && (q.trim() || generic) && <p className="text-sm text-slate-400">Nothing matches</p>}
        </>
      )}
    </div>
  );
}
