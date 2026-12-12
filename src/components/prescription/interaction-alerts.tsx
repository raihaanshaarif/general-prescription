"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertOctagon, AlertTriangle, ChevronDown, Info, ShieldCheck } from "lucide-react";
import { ageConditions, check, makeLookup, resolveMedicine, type Alert, type CheckedMedicine, type InteractionBundle, type MedicineLookup } from "@/lib/drug-interactions";
import { ANAESTHETICS, anaestheticDose, paracetamolOverLimit, weightKg, type Anaesthetic, type RunningCourse } from "@/lib/rx-safety";
import { loadInteractionBundle } from "@/lib/drug-interactions-client";
import { loadMedicineIndex } from "@/lib/medicine-index-client";
import type { MedicineIndex } from "@/lib/medicine-index";
import { DrugProfileEditor, type DrugProfile } from "./drug-profile";

const LOOK = {
  allergy: { label: "Allergy", box: "border-rose-300 bg-rose-50 dark:border-rose-500/40 dark:bg-rose-500/10", tag: "bg-rose-600 text-white", icon: AlertOctagon, tint: "text-rose-700 dark:text-rose-300" },
  serious: { label: "Serious", box: "border-rose-200 bg-rose-50/70 dark:border-rose-500/30 dark:bg-rose-500/10", tag: "bg-rose-600 text-white", icon: AlertOctagon, tint: "text-rose-700 dark:text-rose-300" },
  caution: { label: "Caution", box: "border-amber-200 bg-amber-50/70 dark:border-amber-500/30 dark:bg-amber-500/10", tag: "bg-amber-500 text-white", icon: AlertTriangle, tint: "text-amber-700 dark:text-amber-300" },
  note: { label: "Note", box: "border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/50", tag: "bg-slate-500 text-white", icon: Info, tint: "text-slate-500 dark:text-slate-400" },
} as const;

function Quote({ of, about }: { of: string; about: string }) {
  const [state, setState] = useState<{ generic: string; sentences: string[] } | "loading" | null>(null);
  if (state === null)
    return (
      <button
        type="button"
        className="mt-1 text-[12px] font-medium text-primary-700 underline-offset-2 hover:underline dark:text-primary-300"
        onClick={() => {
          setState("loading");
          fetch(`/api/drug-interactions/quote?of=${encodeURIComponent(of)}&about=${encodeURIComponent(about)}`)
            .then((r) => (r.ok ? r.json() : { generic: "", sentences: [] }))
            .then(setState)
            .catch(() => setState({ generic: "", sentences: [] }));
        }}
      >
        Show the note
      </button>
    );
  if (state === "loading") return <p className="mt-1 text-[12px] text-slate-400">Loading…</p>;
  if (!state.sentences.length) return <p className="mt-1 text-[12px] text-slate-400">The note could not be found.</p>;
  return (
    <blockquote className="mt-1.5 border-l-2 border-slate-300 pl-2.5 text-[12px] italic text-slate-600 dark:border-slate-600 dark:text-slate-300">
      {state.sentences.map((s, i) => (
        <p key={i}>{s}</p>
      ))}
      <footer className="mt-0.5 not-italic text-slate-400">Medicine database, {state.generic}</footer>
    </blockquote>
  );
}

function AlertCard({ alert }: { alert: Alert }) {
  const look = LOOK[alert.level];
  const Icon = look.icon;
  return (
    <li className={`rounded-lg border px-3 py-2 ${look.box}`}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className={`inline-flex items-center gap-1 rounded px-1.5 py-px text-[10.5px] font-bold uppercase tracking-wide ${look.tag}`}>
          <Icon size={11} aria-hidden />
          {look.label}
        </span>
        <span className="text-[13px] font-semibold text-slate-900 dark:text-slate-100">
          {alert.a} <span className="font-normal text-slate-400">+</span> {alert.b}
        </span>
      </div>
      <p className={`mt-1 text-[12px] font-semibold ${look.tint}`}>{alert.title}</p>
      <p className="text-[12.5px] text-slate-700 dark:text-slate-200">{alert.effect}</p>
      <p className="mt-0.5 text-[12.5px] text-slate-700 dark:text-slate-200">
        <span className="font-semibold">What to do: </span>
        {alert.action}
      </p>
      {alert.quote && <Quote of={alert.quote.of} about={alert.quote.about} />}
    </li>
  );
}

/** A medicine's own text from the medicine database (pregnancy and breastfeeding, or child dose), fetched when asked for */
function NoteLink({ label, of, note }: { label: string; of: string; note: "pregnancy" | "child" }) {
  const [state, setState] = useState<{ generic: string; text: string } | "loading" | null>(null);
  return (
    <span className="inline-block align-top">
      <button
        type="button"
        aria-expanded={state !== null}
        className="rounded-full border border-slate-200 px-2 py-0.5 text-[11.5px] font-medium text-slate-700 hover:border-primary-300 hover:text-primary-700 dark:border-slate-700 dark:text-slate-200"
        onClick={() => {
          if (state !== null) return setState(null);
          setState("loading");
          fetch(`/api/drug-interactions/quote?of=${encodeURIComponent(of)}&note=${note}`)
            .then((r) => (r.ok ? r.json() : { generic: "", text: "" }))
            .then(setState)
            .catch(() => setState({ generic: "", text: "" }));
        }}
      >
        {label}
      </button>
      {state === "loading" && <span className="ml-2 text-[12px] text-slate-400">Loading…</span>}
      {state && state !== "loading" && (
        <span className="mt-1 block max-w-2xl whitespace-pre-line rounded-md border border-slate-200 bg-white p-2 text-[12px] leading-relaxed text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
          {state.text || "The medicine database has no text for this."}
          {state.generic && <span className="mt-1 block text-[11px] text-slate-400">Medicine database, {state.generic}</span>}
        </span>
      )}
    </span>
  );
}

const shortDate = (key: string) => new Date(`${key}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

/**
 * Checks the medicines being prescribed against each other, against what the patient already
 * takes (recorded, or still running from an earlier visit), against allergies, and against the
 * patient's conditions, age and weight. Runs in the browser on every change; never blocks saving.
 */
export function InteractionPanel({
  patient,
  medicines,
  draftName,
  medicalHistory = [],
  weight = "",
  recent = [],
  anaesthetic,
}: {
  patient: { id: number; gender: string; age: number | null } & DrugProfile;
  /** The lines of the prescription */
  medicines: { name: string; dose: string }[];
  /** The line being typed, so a warning shows before it is added */
  draftName?: string;
  /** Medical history as recorded on this prescription */
  medicalHistory?: string[];
  /** Weight from the vitals, as typed */
  weight?: string;
  /** Courses from earlier visits that are still running */
  recent?: RunningCourse[];
  /** The local anaesthetic recorded for this visit */
  anaesthetic?: Anaesthetic;
}) {
  // undefined while loading; null when it could not be loaded
  const [bundle, setBundle] = useState<InteractionBundle | null | undefined>(undefined);
  const [index, setIndex] = useState<MedicineIndex | null | undefined>(undefined);
  const [profile, setProfile] = useState<DrugProfile>({ currentMedicines: patient.currentMedicines, drugAllergies: patient.drugAllergies, pregnancyStatus: patient.pregnancyStatus, pregnancyNotedAt: patient.pregnancyNotedAt });
  const [showProfile, setShowProfile] = useState(false);

  useEffect(() => {
    loadInteractionBundle().then(setBundle);
    loadMedicineIndex().then(setIndex);
  }, []);

  const lookup = useMemo<MedicineLookup | undefined>(() => {
    return index ? makeLookup(index.entries) : undefined;
  }, [index]);

  const kg = weightKg(weight);
  const result = useMemo(() => {
    // Both lists must have arrived (or failed): half an answer would look like a clean result
    if (!bundle || index === undefined) return null;
    const lines = medicines.filter((m) => m.name.trim());
    const rx: CheckedMedicine[] = lines.map((m) => resolveMedicine(m.name, bundle, lookup));
    // The line being typed counts once it is recognisably a medicine
    const draft = draftName?.trim() ? resolveMedicine(draftName, bundle, lookup) : null;
    if (draft && draft.keys.length && !rx.some((m) => m.name === draft.name)) rx.push(draft);
    const resolved = [...rx];

    // The anaesthetic given counts as a medicine of this visit
    const agent = anaesthetic && ANAESTHETICS.find((a) => a.name === anaesthetic.agent);
    if (agent) rx.push({ name: `Local anaesthetic: ${agent.name}`, keys: agent.keys, local: false });

    // What the patient already takes: recorded on the patient, or still running from an earlier
    // visit. A course written again today is a continuation, not a second medicine.
    const today = new Set(lines.map((m) => m.name.trim().toLowerCase()));
    const current = [
      ...profile.currentMedicines.map((m) => resolveMedicine(m, bundle, lookup)),
      ...recent.filter((r) => !today.has(r.name.toLowerCase())).map((r) => ({ ...resolveMedicine(r.name, bundle, lookup), name: `${r.name} (prescribed ${shortDate(r.date)})` })),
    ];
    const conditions = [...medicalHistory, ...(profile.pregnancyStatus === "pregnant" ? ["Pregnant"] : profile.pregnancyStatus === "breastfeeding" ? ["Breastfeeding"] : []), ...ageConditions(patient.age)];
    const checked = check(bundle, rx, current, profile.drugAllergies, lookup, conditions);

    // Doses: the day's paracetamol, and the anaesthetic against the maximum for this weight
    const doseAlerts: Alert[] = [];
    const exact = lines.map((m) => ({ m, found: lookup?.(m.name.trim().toLowerCase().replace(/\s+/g, " ")) as { genericName: string; dosageForm: string; strength?: string } | undefined })).filter((x) => x.found?.strength);
    const over = paracetamolOverLimit(
      exact.map(({ m, found }) => ({ name: m.name, generic: found!.genericName, strength: found!.strength!, form: found!.dosageForm, dose: m.dose })),
      { ageYears: patient.age, weightKg: kg }
    );
    if (over)
      doseAlerts.push({
        level: "serious",
        kind: "dose",
        a: over.names.join(" + "),
        b: "Daily limit",
        title: "Paracetamol above the daily limit",
        effect: `About ${over.mgPerDay.toLocaleString()} mg of paracetamol a day${over.perKg ? ` (${over.perKg} mg/kg)` : ""}. The limit for this patient is about ${over.limit.toLocaleString()} mg.${over.estimated ? " Liquid doses are counted as 5 ml spoonfuls." : ""}`,
        action: "Reduce the dose or the number of doses, or keep only one product containing paracetamol.",
      });
    const la = anaesthetic && anaestheticDose(anaesthetic, kg);
    if (la?.over && agent)
      doseAlerts.push({
        level: "serious",
        kind: "dose",
        a: agent.name,
        b: `${anaesthetic!.cartridges} cartridges`,
        title: "Local anaesthetic above the maximum dose",
        effect: `${la.givenMg} mg given${la.givenPerKg ? ` (${la.givenPerKg} mg/kg)` : ""}. The maximum ${la.byWeight ? `for ${kg} kg` : "for an adult"} is ${la.maxMg} mg, about ${la.maxCartridges} cartridges of ${anaesthetic!.volume} ml.`,
        action: "Give no more. Watch for signs of toxicity: numbness around the mouth, ringing in the ears, confusion, twitching.",
      });
    return { alerts: [...doseAlerts, ...checked.alerts], unchecked: checked.unchecked, resolved };
  }, [bundle, index, lookup, medicines, draftName, profile, medicalHistory, recent, anaesthetic, kg, patient.age]);

  // Silence must never be read as "nothing found": say so when the check cannot run
  if (bundle === null)
    return (
      <section aria-label="Interaction check" className="no-print border-t border-slate-100 px-3 py-2.5 dark:border-slate-800">
        <p role="alert" className="flex items-center gap-1.5 text-[12.5px] font-medium text-amber-700 dark:text-amber-300">
          <AlertTriangle size={14} aria-hidden />
          The safety check could not be loaded, so these medicines are not being checked. Reload the page to try again.
        </p>
      </section>
    );
  if (!bundle || !result)
    return (
      <section aria-label="Interaction check" className="no-print border-t border-slate-100 px-3 py-2.5 text-[12px] text-slate-400 dark:border-slate-800">
        Loading the safety check…
      </section>
    );
  const ready = bundle.rules.length > 0;
  const { alerts, unchecked, resolved } = result;
  const count = (level: Alert["level"]) => alerts.filter((a) => a.level === level).length;
  const stop = count("allergy") + count("serious");
  const running = recent.filter((r) => !medicines.some((m) => m.name.trim().toLowerCase() === r.name.toLowerCase()));
  const profileCount = profile.currentMedicines.length + profile.drugAllergies.length + (profile.pregnancyStatus ? 1 : 0);
  const child = patient.age !== null && patient.age < 12;
  const noteFor = profile.pregnancyStatus ? ("pregnancy" as const) : child ? ("child" as const) : null;
  const withNotes = resolved.filter((m) => m.keys.length > 0);

  return (
    <section aria-label="Interaction check" className="no-print border-t border-slate-100 px-3 py-2.5 dark:border-slate-800">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-slate-800 dark:text-slate-100">
          <ShieldCheck size={14} className={alerts.length ? "text-slate-400" : "text-emerald-600"} aria-hidden />
          Safety check
        </span>
        {!ready ? (
          <span className="text-[12px] text-slate-400">The reviewed interaction lists are not loaded yet. Only exact duplicates, exact allergy matches, doses and medicine-database notes are checked.</span>
        ) : medicines.length === 0 && !draftName?.trim() && alerts.length === 0 ? (
          <span className="text-[12px] text-slate-400">Add a medicine to check it.</span>
        ) : alerts.length === 0 ? (
          <span className="text-[12px] text-emerald-700 dark:text-emerald-400">Nothing found for these medicines.</span>
        ) : (
          <span className="flex items-center gap-1.5 text-[11.5px] font-semibold" role="status">
            {stop > 0 && <span className="rounded-full bg-rose-600 px-2 py-px text-white">{stop} serious</span>}
            {count("caution") > 0 && <span className="rounded-full bg-amber-500 px-2 py-px text-white">{count("caution")} caution</span>}
            {count("note") > 0 && <span className="rounded-full bg-slate-500 px-2 py-px text-white">{count("note")} note</span>}
          </span>
        )}
        <button type="button" onClick={() => setShowProfile((s) => !s)} aria-expanded={showProfile} className="ml-auto inline-flex items-center gap-1 text-[12px] font-medium text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white">
          Patient&apos;s medicines and allergies{profileCount > 0 ? ` (${profileCount})` : ""}
          <ChevronDown size={13} className={showProfile ? "rotate-180 transition-transform" : "transition-transform"} aria-hidden />
        </button>
      </div>

      {!showProfile && (profile.drugAllergies.length > 0 || profile.pregnancyStatus) && (
        <p className="mt-1 text-[12px] text-rose-700 dark:text-rose-300">
          {profile.pregnancyStatus && <span className="mr-3 font-semibold">{profile.pregnancyStatus === "pregnant" ? "Pregnant" : "Breastfeeding"}</span>}
          {profile.drugAllergies.length > 0 && (
            <>
              <span className="font-semibold">Allergic to:</span> {profile.drugAllergies.join(", ")}
            </>
          )}
        </p>
      )}
      {running.length > 0 && (
        <p className="mt-1 text-[12px] text-slate-600 dark:text-slate-300">
          <span className="font-semibold">Still running from earlier visits:</span>{" "}
          {running.map((r) => `${r.name} (${shortDate(r.date)}, ${r.assumed ? "length not written, taken as 7 days" : `${r.daysLeft} day${r.daysLeft === 1 ? "" : "s"} left`})`).join("; ")}
        </p>
      )}
      {showProfile && (
        <div className="mt-2 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
          <DrugProfileEditor patientId={patient.id} gender={patient.gender} profile={profile} onChange={setProfile} />
        </div>
      )}

      {alerts.length > 0 && (
        <ul className="mt-2 space-y-1.5">
          {alerts.map((a, i) => (
            <AlertCard key={`${a.kind}-${a.a}-${a.b}-${a.title}-${i}`} alert={a} />
          ))}
        </ul>
      )}
      {noteFor && withNotes.length > 0 && (
        <div className="mt-2 flex flex-wrap items-start gap-1.5 text-[12px] text-slate-600 dark:text-slate-300">
          <span className="pt-0.5 font-semibold">{noteFor === "pregnancy" ? "Pregnancy and breastfeeding notes:" : "Child doses:"}</span>
          {withNotes.map((m) => (
            <NoteLink key={`${noteFor}-${m.name}`} label={m.name} of={m.keys[0]} note={noteFor} />
          ))}
        </div>
      )}
      {child && !kg && medicines.length > 0 && <p className="mt-1.5 text-[12px] text-amber-700 dark:text-amber-300">Enter the child&apos;s weight in Vitals to check paracetamol and anaesthetic doses.</p>}
      {index === null && (
        <p role="alert" className="mt-2 text-[12px] font-medium text-amber-700 dark:text-amber-300">
          The medicine database could not be loaded, so brand names cannot be recognised. Only lines that spell out a generic name are being checked. Reload the page to try again.
        </p>
      )}
      {unchecked.length > 0 && (
        <p className="mt-2 text-[12px] text-slate-500 dark:text-slate-400">
          <span className="font-semibold">Not checked:</span> {unchecked.join(", ")}. {unchecked.length === 1 ? "It is" : "They are"} not in the medicine database, so nothing is known about {unchecked.length === 1 ? "it" : "them"}.
        </p>
      )}
      {(alerts.length > 0 || unchecked.length > 0) && <p className="mt-1.5 text-[11px] text-slate-400">A prescribing aid. It does not cover every risk and does not replace clinical judgement. It never stops you saving.</p>}
    </section>
  );
}
