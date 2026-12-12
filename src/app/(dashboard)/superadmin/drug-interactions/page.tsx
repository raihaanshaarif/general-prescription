"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { ShieldAlert, Upload } from "lucide-react";

type Rule = { id: number; groupA: string; groupB: string; severity: string; effect: string; action: string };
type Status = {
  latest: { id: number; groupRows: number; ruleRows: number; createdAt: string } | null;
  rules: number;
  serious: number;
  caution: number;
  members: number;
  groups: number;
  ruleList: Rule[];
  names: Record<string, string>;
  ingredients: Record<string, string[]>;
  conditionList: { id: number; condition: string; keywords: string; group: string; severity: string; effect: string; action: string }[];
};
type Outcome = { ok: true; groups: number; ingredients: number; rules: number; conditions: number; warnings: string[] } | { ok: false; error: string; errors: string[] };

const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** The interaction lists every clinic's prescriptions are checked against: import the two files, and read what is loaded. */
export default function DrugInteractionsPage() {
  const { data: session } = useSession();
  const router = useRouter();
  const user = session?.user as { userType?: string } | undefined;
  const [status, setStatus] = useState<Status | null>(null);
  const [classesFile, setClassesFile] = useState<File | null>(null);
  const [rulesFile, setRulesFile] = useState<File | null>(null);
  const [conditionsFile, setConditionsFile] = useState<File | null>(null);
  const conditionsInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [q, setQ] = useState("");
  const [level, setLevel] = useState("all");
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const classesInput = useRef<HTMLInputElement>(null);
  const rulesInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const r = await fetch("/api/superadmin/drug-interactions");
    if (r.ok) setStatus(await r.json());
  }, []);
  useEffect(() => {
    if (!user) return;
    if (user.userType !== "superadmin") return router.push("/dashboard");
    load();
  }, [user, router, load]);

  const runImport = async () => {
    const pair = Boolean(classesFile && rulesFile);
    if (!pair && !(conditionsFile && !classesFile && !rulesFile)) return;
    setBusy(true);
    setOutcome(null);
    try {
      const res = await fetch("/api/superadmin/drug-interactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...(pair ? { classes: await classesFile!.text(), rules: await rulesFile!.text() } : {}), ...(conditionsFile ? { conditions: await conditionsFile.text() } : {}) }),
      });
      const body = await res.json().catch(() => ({}));
      setOutcome(res.ok ? body : { ok: false, error: body.error ?? "The import failed.", errors: body.errors ?? [] });
      if (res.ok) {
        setClassesFile(null);
        setRulesFile(null);
        setConditionsFile(null);
        if (conditionsInput.current) conditionsInput.current.value = "";
        if (classesInput.current) classesInput.current.value = "";
        if (rulesInput.current) rulesInput.current.value = "";
        await load();
      }
    } finally {
      setBusy(false);
    }
  };

  const shown = useMemo(() => {
    if (!status) return [];
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return status.ruleList.filter((r) => {
      if (level !== "all" && r.severity !== level) return false;
      const hay = `${status.names[r.groupA] ?? r.groupA} ${status.names[r.groupB] ?? r.groupB} ${r.effect} ${r.action} ${(status.ingredients[r.groupA] ?? []).join(" ")} ${(status.ingredients[r.groupB] ?? []).join(" ")}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    });
  }, [status, q, level]);

  // Either the classes and rules files together (with or without conditions), or the conditions file alone
  const onlyConditions = Boolean(conditionsFile && !classesFile && !rulesFile);
  const canImport = Boolean(classesFile && rulesFile) || onlyConditions;

  if (!status) return <div className="p-6 text-sm text-slate-500">Loading…</div>;
  const name = (g: string) => status.names[g] ?? g;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900 dark:text-slate-100">
          <ShieldAlert size={20} aria-hidden /> Drug Interactions
        </h1>
        <p className="mt-1 text-sm text-slate-500">The reviewed lists every clinic&apos;s prescriptions are checked against. Clinics cannot change them.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-5">
        {[
          ["Rules", status.rules],
          ["Serious", status.serious],
          ["Caution", status.caution],
          ["Condition rules", status.conditionList.length],
          ["Medicines covered", status.members],
        ].map(([label, value]) => (
          <div key={label} className="card p-4">
            <p className="text-xs font-medium text-slate-500">{label}</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">{Number(value).toLocaleString()}</p>
          </div>
        ))}
      </div>

      <div className="card space-y-3 p-4">
        <div>
          <h2 className="card-title">Import the lists</h2>
          <p className="card-subtitle">
            The classes and rules files are imported together. The conditions file can go with them or be imported by itself; when it is left out, the condition rules already loaded are kept. The new lists replace the old ones for every clinic at once. If any file has a mistake, nothing changes.
            {status.latest ? ` Last imported ${when(status.latest.createdAt)}.` : " Nothing has been imported yet."}
          </p>
        </div>
        <div className="grid gap-3 lg:grid-cols-3">
          <label className="block">
            <span className="form-label">Classes file (drug-classes.csv)</span>
            <input ref={classesInput} type="file" accept=".csv,text/csv" className="form-input" onChange={(e) => setClassesFile(e.target.files?.[0] ?? null)} />
            <span className="mt-1 block text-xs text-slate-400">Columns: group, group_name, ingredient</span>
          </label>
          <label className="block">
            <span className="form-label">Rules file (interaction-rules.csv)</span>
            <input ref={rulesInput} type="file" accept=".csv,text/csv" className="form-input" onChange={(e) => setRulesFile(e.target.files?.[0] ?? null)} />
            <span className="mt-1 block text-xs text-slate-400">Columns: group_a, group_b, severity, effect, action. A rule whose decision column says remove or reject is left out.</span>
          </label>
          <label className="block">
            <span className="form-label">Conditions file (condition-rules.csv), optional</span>
            <input ref={conditionsInput} type="file" accept=".csv,text/csv" className="form-input" onChange={(e) => setConditionsFile(e.target.files?.[0] ?? null)} />
            <span className="mt-1 block text-xs text-slate-400">Columns: condition, keywords, group, severity, effect, action. Warnings for asthma, kidney disease, pregnancy, children and the like.</span>
          </label>
        </div>
        <button type="button" onClick={runImport} disabled={busy || !canImport} className="btn-primary">
          <Upload size={15} aria-hidden /> {busy ? "Importing…" : onlyConditions ? "Import the conditions file" : conditionsFile ? "Import all three files" : "Import both files"}
        </button>
        {!canImport && (classesFile || rulesFile) && <p className="text-xs text-amber-700 dark:text-amber-300">The classes and rules files go together: choose both. The conditions file can be imported by itself.</p>}
        {outcome?.ok && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
            Done. Loaded now: {outcome.rules} interaction rules across {outcome.groups} groups and {outcome.ingredients} medicines, and {outcome.conditions} condition rules.
            {outcome.warnings.length > 0 && (
              <ul className="mt-1 list-disc pl-5 text-xs">
                {outcome.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            )}
          </div>
        )}
        {outcome && !outcome.ok && (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
            {outcome.error}
            <ul className="mt-1 list-disc pl-5 text-xs">
              {outcome.errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="card">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4 dark:border-slate-800">
          <div className="mr-auto">
            <h2 className="card-title">Loaded rules</h2>
            <p className="card-subtitle">
              {shown.length} of {status.rules}. Click a group to see its medicines.
            </p>
          </div>
          <select value={level} onChange={(e) => setLevel(e.target.value)} className="form-input h-9 w-36" aria-label="Severity">
            <option value="all">All severities</option>
            <option value="serious">Serious</option>
            <option value="caution">Caution</option>
          </select>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search: warfarin, NSAID, bleeding…" className="form-input h-9 w-64" aria-label="Search rules" />
        </div>
        {status.rules === 0 ? (
          <p className="p-6 text-sm text-slate-500">No rules are loaded. Import the two files above.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-800/50">
                <tr>
                  <th className="px-4 py-2">Severity</th>
                  <th className="px-4 py-2">Between</th>
                  <th className="px-4 py-2">Effect</th>
                  <th className="px-4 py-2">What to do</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {shown.map((r) => (
                  <tr key={r.id} className="align-top">
                    <td className="px-4 py-2.5">
                      <span className={`rounded px-1.5 py-0.5 text-[11px] font-bold uppercase ${r.severity === "serious" ? "bg-rose-600 text-white" : "bg-amber-500 text-white"}`}>{r.severity}</span>
                    </td>
                    <td className="px-4 py-2.5">
                      {[r.groupA, r.groupB].map((g, i) => (
                        <div key={`${g}-${i}`}>
                          <button type="button" onClick={() => setOpenGroup(openGroup === `${r.id}-${g}` ? null : `${r.id}-${g}`)} className="text-left font-medium text-slate-900 underline-offset-2 hover:underline dark:text-slate-100">
                            {name(g)}
                          </button>
                          {openGroup === `${r.id}-${g}` && <p className="mb-1 max-w-xs text-xs text-slate-500">{(status.ingredients[g] ?? []).join(", ")}</p>}
                        </div>
                      ))}
                    </td>
                    <td className="max-w-sm px-4 py-2.5 text-slate-700 dark:text-slate-200">{r.effect}</td>
                    <td className="max-w-sm px-4 py-2.5 text-slate-700 dark:text-slate-200">{r.action}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <div className="border-b border-slate-100 p-4 dark:border-slate-800">
          <h2 className="card-title">Loaded condition rules</h2>
          <p className="card-subtitle">A medicine group that needs care in a patient with a condition. The condition is recognised from the medical history on the prescription, from pregnancy or breastfeeding on the patient, and from age.</p>
        </div>
        {status.conditionList.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">No condition rules are loaded. Import the conditions file with the other two.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-800/50">
                <tr>
                  <th className="px-4 py-2">Severity</th>
                  <th className="px-4 py-2">Condition and medicines</th>
                  <th className="px-4 py-2">Effect</th>
                  <th className="px-4 py-2">What to do</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {status.conditionList
                  .filter((c) => (level === "all" || c.severity === level) && q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => `${c.condition} ${c.keywords} ${name(c.group)} ${c.effect} ${c.action}`.toLowerCase().includes(w)))
                  .map((c) => (
                    <tr key={c.id} className="align-top">
                      <td className="px-4 py-2.5">
                        <span className={`rounded px-1.5 py-0.5 text-[11px] font-bold uppercase ${c.severity === "serious" ? "bg-rose-600 text-white" : "bg-amber-500 text-white"}`}>{c.severity}</span>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-slate-900 dark:text-slate-100">{c.condition}</div>
                        <div className="text-slate-700 dark:text-slate-200">{name(c.group)}</div>
                        <div className="mt-0.5 max-w-xs text-xs text-slate-400">Recognised by: {c.keywords.split("|").join(", ")}</div>
                      </td>
                      <td className="max-w-sm px-4 py-2.5 text-slate-700 dark:text-slate-200">{c.effect}</td>
                      <td className="max-w-sm px-4 py-2.5 text-slate-700 dark:text-slate-200">{c.action}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
