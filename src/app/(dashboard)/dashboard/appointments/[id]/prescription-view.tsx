"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { defaultMeal, type RxLanguage } from "@/lib/rx-language";
import clsx from "clsx";
import {
  CalendarClock,
  ClipboardList,
  Columns2,
  EyeOff,
  FlaskConical,
  History,
  Maximize2,
  Minimize2,
  Pill,
  Printer,
  FileDown,
  MessageCircle,
  Rows2,
  Stethoscope,
} from "lucide-react";
import { formatDate } from "@/lib/utils";
import { TemplateModal } from "@/components/template-modal";
import type { PrescriptionData, Medicine, SuggestionItem } from "./appointment-editor";
import { formatTaperSummary, isTapered, taperSteps } from "@/lib/medicine-taper";
import { ANAESTHETICS, CARTRIDGE_VOLUMES, EMPTY_ANAESTHETIC, anaestheticDose, matchingTemplates, runningCourses, weightKg } from "@/lib/rx-safety";
import { investigationKey, type InvestigationOption, type PendingInvestigation } from "@/lib/investigations";
import { InvestigationList } from "@/components/investigation-list";
import { downloadPaperPdf, pdfName, whatsappNumber } from "@/lib/paper-pdf";
import { PrescriptionPaper, type RxSection } from "@/components/prescription/prescription-paper";
import { PreviousPrescriptions } from "@/components/prescription/previous-prescriptions";
import type { PreviousPrescription } from "@/lib/previous-prescriptions";
import { TagInput } from "@/components/prescription/tag-input";
import { InteractionPanel } from "@/components/prescription/interaction-alerts";
import { EMPTY_MEDICINE, MedicineTable } from "@/components/prescription/medicine-table";
import {
  EMPTY_REFERRAL,
  ON_EXAMINATION_OPTIONS,
  REFERRAL_SPECIALTIES,
  VITAL_FIELDS,
  hasReferral,
  vitalFlag,
} from "@/lib/prescription-extras";

interface Props {
  patient: {
    id: number;
    patientNo: number;
    name: string;
    gender: string;
    phone: string;
    address: string;
    bloodGroup: string;
    age: number | null;
    /** What the patient already takes and is allergic to, for the interaction check */
    currentMedicines?: string[];
    drugAllergies?: string[];
    pregnancyStatus?: string | null;
    pregnancyNotedAt?: string | null;
  };
  doctor: {
    name: string;
    designation: string;
  };
  appointment: {
    id: number;
    datetime: string;
  };
  data: PrescriptionData;
  setData: (d: PrescriptionData) => void;
  pendingInvestigations: PendingInvestigation[];
  /** Medicines from the patient's most recent earlier visit that had any. */
  lastRx: { date: string; medicines: Medicine[] } | null;
  previousPrescriptions: PreviousPrescription[];
  options: {
    chiefComplaints: string[];
    onExamination: string[];
    groups: Record<"chiefComplaints" | "onExamination" | "medicalHistory" | "dentalHistory", Record<string, string>>;
    medicalHistory: string[];
    dentalHistory: string[];
    investigations: InvestigationOption[];
    medicines: string[];
    medicineDosages: string[];
    medicineMeals: string[];
    medicineDurations: string[];
    /** The doctor's prescription language: the lists above are already only this language */
    rxLanguage: RxLanguage;
    suggestions: { name: string; type: string }[];
  };
  /** Saves unsaved changes before the paper leaves the screen as a PDF or link. */
  onBeforeShare?: () => Promise<void>;
  settings: {
    companyName: string;
    companyTagline: string;
    printHeader: string;
    printHeaderLeft: string;
    printHeaderRight: string;
    printFooter: string;
    printHeaderDisabled: boolean;
    printHeaderHeight: number;
  };
}

/** Width the paper is laid out at before it is scaled to fit the preview panel. */
const PAPER_WIDTH = 794;
/** Height of one A4 page at that width. */
const PAGE_HEIGHT = Math.round(PAPER_WIDTH * 1.414);

/** Short labels so the five vitals fit on one row. */
const VITAL_SHORT: Partial<Record<string, string>> = { bloodSugar: "RBS", temperature: "Temp" };

type CardId = "clinical" | "investigations" | "medicines" | "advice" | "followup";

/** Where a click on a part of the paper should land in the editor. */
const SECTION_TARGET: Record<RxSection, { card: CardId; focus: string }> = {
  cc: { card: "clinical", focus: "rx-cc" },
  medical: { card: "clinical", focus: "rx-medical" },
  dental: { card: "clinical", focus: "rx-dental" },
  oe: { card: "clinical", focus: "rx-oe" },
  vitals: { card: "clinical", focus: "vital-bp" },
  investigations: { card: "investigations", focus: "rx-investigation-input" },
  medicines: { card: "medicines", focus: "rx-medicine-search" },
  advice: { card: "advice", focus: "rx-advice-custom" },
  note: { card: "followup", focus: "special-note" },
  referral: { card: "followup", focus: "referral-specialty" },
  nextVisit: { card: "followup", focus: "next-visit-date" },
};

function addDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  // Local date, not UTC, so "+7 days" late in the evening is still 7 days ahead
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function readPref<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const v = window.localStorage.getItem(key);
    return allowed.includes(v as T) ? (v as T) : fallback;
  } catch {
    return fallback;
  }
}

function writePref(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Private windows can refuse storage; the choice just won't be remembered
  }
}

export function PrescriptionView({
  patient,
  doctor,
  appointment,
  data,
  setData,
  pendingInvestigations,
  lastRx,
  previousPrescriptions,
  options,
  settings,
  onBeforeShare,
}: Props) {
  const [templateModal, setTemplateModal] = useState<"medicine" | "advice" | null>(null);
  const [draft, setDraft] = useState<Medicine>({ ...EMPTY_MEDICINE, meal: defaultMeal(options.rxLanguage) });
  const [active, setActive] = useState<RxSection | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [showPrevious, setShowPrevious] = useState(false);
  const [customAdvice, setCustomAdvice] = useState({ name: "", type: "" });

  // Preview panel
  const [position, setPosition] = useState<"side" | "below">("side");
  const [hidden, setHidden] = useState(false);
  const [fullScreen, setFullScreen] = useState(false);
  const [fit, setFit] = useState(true);
  const [zoom, setZoom] = useState(0.75);
  const [pages, setPages] = useState(1);
  const scrollRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLDivElement>(null);

  // PDF and WhatsApp
  const [sharing, setSharing] = useState<"" | "pdf" | "whatsapp">("");
  const [shareNote, setShareNote] = useState<{ text: string; url?: string; local?: boolean } | null>(null);
  const savePdf = async () => {
    if (!paperRef.current) return;
    await downloadPaperPdf(paperRef.current, pdfName(patient.patientNo, appointment.datetime));
  };
  const onPdf = async () => {
    setSharing("pdf");
    try {
      await onBeforeShare?.();
      await savePdf();
    } finally {
      setSharing("");
    }
  };
  const onWhatsApp = async () => {
    // Open the tab now: browsers block a window opened after an await
    const tab = window.open("about:blank", "_blank");
    setSharing("whatsapp");
    setShareNote(null);
    try {
      await onBeforeShare?.();
      const res = await fetch(`/api/appointments/${appointment.id}/share`, { method: "POST" });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error || "Could not make the link");
      const greeting = `${patient.name}, your prescription from ${doctor.name}`;
      let text: string;
      if (body.reachable) {
        text = `${greeting}:\n${body.url}\n\nOpen it to view or download the PDF. The link works for 30 days.`;
        setShareNote({ text: "Link made. It works for 30 days.", url: body.url });
      } else {
        // The app is not online yet, so a link would not open on the patient's phone: send the PDF instead
        await savePdf();
        text = `${greeting} is attached as a PDF.`;
        setShareNote({ text: "The PDF was downloaded. Attach it in the WhatsApp chat. A link only works once the app is online.", local: true });
      }
      const number = whatsappNumber(patient.phone);
      const url = `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
      if (tab) tab.location.href = url;
      else window.open(url, "_blank");
    } catch (e) {
      tab?.close();
      setShareNote({ text: e instanceof Error ? e.message : "Could not share" });
    } finally {
      setSharing("");
    }
  };
  const stopLinks = async () => {
    const res = await fetch(`/api/appointments/${appointment.id}/share`, { method: "DELETE" });
    const body = await res.json().catch(() => null);
    setShareNote({ text: res.ok ? `Turned off ${body?.revoked ?? 0} link${body?.revoked === 1 ? "" : "s"} to this prescription.` : "Could not turn the links off" });
  };

  useEffect(() => {
    setPosition(readPref("rx-preview-position", ["side", "below"] as const, "side"));
    setHidden(readPref("rx-preview-hidden", ["yes", "no"] as const, "no") === "yes");
  }, []);

  // Give the editor the full width: fold the app sidebar away while prescribing
  useEffect(() => {
    window.dispatchEvent(new CustomEvent("dm:focus-mode", { detail: true }));
    return () => {
      window.dispatchEvent(new CustomEvent("dm:focus-mode", { detail: false }));
    };
  }, []);

  // Scale the paper to the panel width
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const measure = () => {
      const available = el.clientWidth - 24;
      if (available <= 0) return;
      const max = fullScreen ? 1.35 : 1;
      setZoom(fit ? Math.max(0.4, Math.min(max, available / PAPER_WIDTH)) : 1);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [fit, fullScreen, position, hidden]);

  // How many A4 pages the paper will take
  useEffect(() => {
    const el = paperRef.current;
    if (!el) return;
    const measure = () => {
      const height = el.getBoundingClientRect().height / (zoom || 1);
      setPages(Math.max(1, Math.ceil((height - 8) / PAGE_HEIGHT)));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [zoom, hidden]);

  // Keyboard: "/" jumps to the medicine search, Esc leaves full screen
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setFullScreen(false);
        return;
      }
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable) return;
      e.preventDefault();
      goTo("medicines");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // goTo only uses state setters and element ids
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const scrollToCard = (card: CardId) => {
    document.getElementById(`rx-card-${card}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  // Courses from earlier visits the patient should still be taking: checked against today's medicines
  const recent = useMemo(() => runningCourses(previousPrescriptions, appointment.datetime.slice(0, 10)), [previousPrescriptions, appointment.datetime]);
  const anaesthetic = data.anaesthetic ?? EMPTY_ANAESTHETIC;
  const laDose = anaestheticDose(anaesthetic, weightKg(data.vitals.weight));

  // The doctor's saved sets, offered when their name matches a diagnosis or treatment of this visit
  const [templates, setTemplates] = useState<{ id: number; name: string; type: string; medicines: Medicine[] | null; suggestions: SuggestionItem[] | null }[]>([]);
  useEffect(() => {
    fetch("/api/prescription-templates")
      .then((r) => (r.ok ? r.json() : []))
      .then((list) => Array.isArray(list) && setTemplates(list))
      .catch(() => {});
  }, [templateModal]); // again after the template window closes: one may have been saved or deleted
  const visitNames = useMemo(
    () => data.treatmentPlans.flatMap((t) => [t.dental_diagnosis, t.treatment_plan, ...((t as { treatment_items?: { name: string }[] }).treatment_items ?? []).map((i) => i.name)]).filter((n): n is string => Boolean(n && n.trim())),
    [data.treatmentPlans]
  );
  const suggestedMedicineSets = matchingTemplates(templates.filter((t) => t.type === "medicine" && (t.medicines?.length ?? 0) > 0), visitNames).filter(({ template }) => !template.medicines!.every((m) => data.medicines.some((e) => e.name === m.name)));
  const suggestedAdviceSets = matchingTemplates(templates.filter((t) => t.type !== "medicine" && (t.suggestions?.length ?? 0) > 0), visitNames).filter(({ template }) => !template.suggestions!.every((a) => data.suggestions.some((e) => e.name === a.name && e.type === a.type)));

  const goTo = (section: RxSection) => {
    const target = SECTION_TARGET[section];
    setFullScreen(false);
    setActive(section);
    scrollToCard(target.card);
    // After the scroll has started, so the browser does not jump to the field first
    window.setTimeout(() => document.getElementById(target.focus)?.focus({ preventScroll: true }), 50);
  };

  const currentKeys = new Set(data.investigations.map(investigationKey));
  const pendingCount = pendingInvestigations.filter((p) => !currentKeys.has(investigationKey(p))).length;

  const clinicalCount =
    data.chiefComplaints.length +
    data.medicalHistory.length +
    data.dentalHistory.length +
    data.onExamination.length +
    VITAL_FIELDS.filter((f) => data.vitals[f.key]).length;
  const followUpCount = (data.nextVisitDate ? 1 : 0) + (hasReferral(data.referral) ? 1 : 0) + (data.specialNote.trim() ? 1 : 0);

  const nav: { id: CardId; label: string; count: number; icon: typeof Pill; warn?: boolean }[] = [
    { id: "clinical", label: "Clinical", count: clinicalCount, icon: Stethoscope },
    { id: "investigations", label: "Tests", count: data.investigations.length, icon: FlaskConical, warn: pendingCount > 0 },
    { id: "medicines", label: "Medicines", count: data.medicines.length, icon: Pill },
    { id: "advice", label: "Advice", count: data.suggestions.length, icon: ClipboardList },
    { id: "followup", label: "Follow-up", count: followUpCount, icon: CalendarClock },
  ];

  // ----- Medicines -----
  const sameMedicine = (a: Medicine, b: Medicine) => JSON.stringify(a) === JSON.stringify(b);
  const appendMedicines = (items: Medicine[]) => {
    const fresh = items.filter((m) => !data.medicines.some((existing) => sameMedicine(existing, m)));
    if (fresh.length > 0) setData({ ...data, medicines: [...data.medicines, ...fresh] });
  };

  const saveTemplate = async (type: "medicine" | "advice") => {
    const name = prompt(
      (type === "medicine" ? "Template name (e.g. Post-Extraction Kit):" : "Template name (e.g. Post-Extraction Advice):") +
        "\n\nTip: put a treatment or diagnosis in the name (Extraction, Root canal, Pulpitis). The set is then offered by itself on any visit that has it."
    );
    if (!name?.trim()) return;
    const res = await fetch("/api/prescription-templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        type === "medicine"
          ? { name: name.trim(), type, medicines: data.medicines }
          : { name: name.trim(), type, suggestions: data.suggestions }
      ),
    });
    alert(!res.ok ? "Could not save the template." : res.status === 200 ? `Template "${name.trim()}" already existed, so it was updated.` : "Template saved.");
  };

  // ----- Advice -----
  const hasAdvice = (s: SuggestionItem) => data.suggestions.some((x) => x.name === s.name && x.type === s.type);
  const toggleAdvice = (s: SuggestionItem) =>
    setData({
      ...data,
      suggestions: hasAdvice(s)
        ? data.suggestions.filter((x) => !(x.name === s.name && x.type === s.type))
        : [...data.suggestions, { name: s.name, type: s.type }],
    });
  const adviceTypes = Array.from(new Set(options.suggestions.map((o) => o.type)));
  // Advice typed by hand, or saved earlier and since removed from Settings
  const customAdviceItems = data.suggestions.filter(
    (s) => !options.suggestions.some((o) => o.name === s.name && o.type === s.type)
  );
  const addCustomAdvice = () => {
    const name = customAdvice.name.trim();
    if (!name) return;
    const item = { name, type: customAdvice.type.trim() || "General" };
    if (!hasAdvice(item)) setData({ ...data, suggestions: [...data.suggestions, item] });
    setCustomAdvice({ name: "", type: customAdvice.type });
  };

  const followUps: [string, number][] = [
    ["In 3 days", 3],
    ["In 7 days", 7],
    ["In 15 days", 15],
    ["In 1 month", 30],
  ];

  const side = position === "side" && !hidden;

  return (
    <div
      className={clsx(
        "rx-layout grid items-start gap-4",
        side && "xl:grid-cols-[minmax(0,1fr)_minmax(0,46%)]"
      )}
    >
      {/* ============ EDITOR ============ */}
      <div
        className="no-print min-w-0 space-y-3"
        onFocusCapture={(e) => {
          const field = (e.target as HTMLElement).closest<HTMLElement>("[data-rx-field]");
          if (field) setActive(field.dataset.rxField as RxSection);
        }}
      >
        {/* Section tabs */}
        <div className="sticky top-[56px] z-[15] flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-white p-1 shadow-soft before:absolute before:inset-x-0 before:-top-3 before:h-3 before:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:before:bg-slate-950 xl:top-[calc(56px_+_var(--eh,64px))]">
          {nav.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => scrollToCard(n.id)}
              className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[12.5px] font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <n.icon size={14} aria-hidden />
              {n.label}
              {n.count > 0 && (
                <span className="rounded-full bg-primary-50 px-1.5 text-[11px] font-semibold tabular-nums text-primary-700 dark:bg-primary-500/15 dark:text-primary-200">
                  {n.count}
                </span>
              )}
              {n.warn && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" title="Results pending" />}
            </button>
          ))}
          {previousPrescriptions.length > 0 && (
            <button
              type="button"
              onClick={() => setShowPrevious(true)}
              className="ml-auto inline-flex items-center gap-1.5 rounded-md bg-primary-600 px-2.5 py-1.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-primary-700"
            >
              <History size={14} aria-hidden />
              Previous prescriptions
              <span className="rounded-full bg-white/25 px-1.5 text-[11px] tabular-nums">{previousPrescriptions.length}</span>
            </button>
          )}
          <span className={clsx("hidden pr-2 text-[11px] text-slate-400", previousPrescriptions.length === 0 ? "ml-auto min-[1700px]:inline" : "min-[2100px]:inline")}>
            <kbd className="rounded border border-slate-300 px-1 font-sans dark:border-slate-600">/</kbd> medicine search
            <span className="mx-1.5">·</span>
            <kbd className="rounded border border-slate-300 px-1 font-sans dark:border-slate-600">Ctrl</kbd>+
            <kbd className="rounded border border-slate-300 px-1 font-sans dark:border-slate-600">S</kbd> save
          </span>
          {hidden && (
            <button
              type="button"
              onClick={() => {
                setHidden(false);
                writePref("rx-preview-hidden", "no");
              }}
              className="btn-secondary btn-sm"
            >
              Show preview
            </button>
          )}
        </div>

        {/* Clinical */}
        <section id="rx-card-clinical" className="rx-card">
          <div className="rx-card-header">
            <Stethoscope size={15} className="text-primary-600" aria-hidden />
            <h2 className="rx-card-title">Clinical</h2>
            <span className="text-[12px] text-slate-400">Type and press Enter, or click a suggestion</span>
          </div>
          <div className="grid gap-x-4 gap-y-3.5 p-4 md:grid-cols-2">
            <div data-rx-field="vitals" className="md:col-span-2">
              <span className="rx-label">Vitals</span>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                {VITAL_FIELDS.map((f) => {
                  const flag = vitalFlag(f.key, data.vitals[f.key]);
                  return (
                    <div key={f.key}>
                      <div
                        className={clsx(
                          "flex items-center rounded-md border bg-white focus-within:ring-2 dark:bg-slate-900",
                          flag
                            ? "border-red-300 focus-within:ring-red-500/20 dark:border-red-500/50"
                            : "border-slate-300 focus-within:border-primary-500 focus-within:ring-primary-500/20 dark:border-slate-700"
                        )}
                      >
                        <label htmlFor={`vital-${f.key}`} className="shrink-0 pl-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          {VITAL_SHORT[f.key] ?? f.label}
                        </label>
                        <input
                          id={`vital-${f.key}`}
                          type="text"
                          inputMode={f.key === "bp" ? "text" : "decimal"}
                          value={data.vitals[f.key]}
                          placeholder={f.placeholder}
                          title={`${f.label} (${f.unit})`}
                          onChange={(e) => setData({ ...data, vitals: { ...data.vitals, [f.key]: e.target.value } })}
                          className={clsx(
                            "w-full min-w-0 border-0 bg-transparent px-2 py-1.5 text-right text-[13px] font-medium tabular-nums outline-none focus:ring-0",
                            flag ? "text-red-600 dark:text-red-400" : "text-slate-800 dark:text-slate-100"
                          )}
                        />
                      </div>
                      <p className={clsx("mt-0.5 text-right text-[10px]", flag ? "font-semibold text-red-600 dark:text-red-400" : "text-slate-400")}>
                        {flag ? `${flag} · ${f.unit}` : f.unit}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
            <div data-rx-field="anaesthetic" className="md:col-span-2">
              <span className="rx-label">Local anaesthetic given</span>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  id="rx-anaesthetic"
                  aria-label="Local anaesthetic"
                  value={anaesthetic.agent}
                  onChange={(e) => setData({ ...data, anaesthetic: { ...anaesthetic, agent: e.target.value } })}
                  className="form-input h-8 w-full max-w-xs px-2 py-1 text-[12.5px]"
                >
                  <option value="">None recorded</option>
                  {ANAESTHETICS.map((a) => (
                    <option key={a.name} value={a.name}>
                      {a.name}
                    </option>
                  ))}
                </select>
                {anaesthetic.agent && (
                  <>
                    <input
                      aria-label="Number of cartridges"
                      inputMode="decimal"
                      value={anaesthetic.cartridges}
                      onChange={(e) => setData({ ...data, anaesthetic: { ...anaesthetic, cartridges: e.target.value.replace(/[^0-9০-৯.]/g, "").slice(0, 5) } })}
                      placeholder="0"
                      className="form-input h-8 w-16 px-2 py-1 text-center text-[12.5px] tabular-nums"
                    />
                    <span className="text-[12px] text-slate-500">cartridges of</span>
                    <select aria-label="Cartridge size" value={anaesthetic.volume} onChange={(e) => setData({ ...data, anaesthetic: { ...anaesthetic, volume: e.target.value } })} className="form-input h-8 w-20 px-2 py-1 text-[12.5px]">
                      {CARTRIDGE_VOLUMES.map((v) => (
                        <option key={v} value={v}>
                          {v} ml
                        </option>
                      ))}
                    </select>
                    <input
                      aria-label="Anaesthetic note"
                      value={anaesthetic.note}
                      onChange={(e) => setData({ ...data, anaesthetic: { ...anaesthetic, note: e.target.value.slice(0, 500) } })}
                      placeholder="Site or technique, e.g. IANB right"
                      className="form-input h-8 min-w-[10rem] flex-1 px-2 py-1 text-[12.5px]"
                    />
                    <button type="button" onClick={() => setData({ ...data, anaesthetic: { ...EMPTY_ANAESTHETIC } })} className="btn-ghost btn-sm">
                      Clear
                    </button>
                  </>
                )}
              </div>
              {laDose && (
                <p className={clsx("mt-1 text-[12px]", laDose.over ? "font-semibold text-red-600 dark:text-red-400" : "text-slate-500 dark:text-slate-400")}>
                  {laDose.givenMg !== null && (
                    <>
                      {laDose.givenMg} mg given{laDose.givenPerKg ? ` (${laDose.givenPerKg} mg/kg)` : ""}
                      {laDose.adrenalineMcg ? `, adrenaline ${laDose.adrenalineMcg} mcg` : ""}.{" "}
                    </>
                  )}
                  Maximum {laDose.byWeight ? `for ${weightKg(data.vitals.weight)} kg` : weightKg(data.vitals.weight) ? "for this patient" : "for an adult (enter the weight in Vitals for a child or a small adult)"}: {laDose.maxMg} mg, about {laDose.maxCartridges} cartridges.
                  {laDose.over ? " This is above the maximum." : ""}
                </p>
              )}
              <p className="mt-0.5 text-[11px] text-slate-400">Kept in the patient&apos;s record. It does not print on the prescription.</p>
            </div>
            <div data-rx-field="cc">
              <TagInput
                id="rx-cc"
                label="Chief complaint"
                items={data.chiefComplaints}
                options={options.chiefComplaints}
                groups={options.groups.chiefComplaints}
                onChange={(items) => setData({ ...data, chiefComplaints: items })}
              />
            </div>
            <div data-rx-field="oe">
              <TagInput
                id="rx-oe"
                label="On examination"
                items={data.onExamination}
                options={options.onExamination.length ? options.onExamination : ON_EXAMINATION_OPTIONS}
                groups={options.groups.onExamination}
                placeholder="e.g. TOP on 36"
                onChange={(items) => setData({ ...data, onExamination: items })}
              />
            </div>
            <div data-rx-field="medical">
              <TagInput
                id="rx-medical"
                label="Medical history / alerts"
                tone="alert"
                items={data.medicalHistory}
                options={options.medicalHistory}
                groups={options.groups.medicalHistory}
                onChange={(items) => setData({ ...data, medicalHistory: items })}
              />
            </div>
            <div data-rx-field="dental">
              <TagInput
                id="rx-dental"
                label="Dental history"
                tone="neutral"
                items={data.dentalHistory}
                options={options.dentalHistory}
                groups={options.groups.dentalHistory}
                onChange={(items) => setData({ ...data, dentalHistory: items })}
              />
            </div>
          </div>
        </section>

        {/* Investigations */}
        <section id="rx-card-investigations" className="rx-card" data-rx-field="investigations">
          <div className="rx-card-header">
            <FlaskConical size={15} className="text-primary-600" aria-hidden />
            <h2 className="rx-card-title">Investigations</h2>
            {pendingCount > 0 && (
              <span className="badge badge-warning">
                {pendingCount} result{pendingCount > 1 ? "s" : ""} pending
              </span>
            )}
            <span className="text-[12px] text-slate-400">X-rays ask for the teeth; add the result when the report is back</span>
          </div>
          <InvestigationList
            items={data.investigations}
            options={options.investigations}
            teethType={data.teethType}
            pending={pendingInvestigations}
            onUpdate={(items) => setData({ ...data, investigations: items })}
          />
        </section>

        {/* Medicines */}
        <section id="rx-card-medicines" className="rx-card" data-rx-field="medicines">
          <div className="rx-card-header">
            <Pill size={15} className="text-primary-600" aria-hidden />
            <h2 className="rx-card-title">Medicines</h2>
            <div className="ml-auto flex flex-wrap items-center gap-1.5">
              {lastRx && (
                <button
                  type="button"
                  onClick={() => appendMedicines(lastRx.medicines)}
                  className="btn-secondary btn-sm"
                  title={lastRx.medicines.map((m) => m.name).join(", ")}
                >
                  Repeat last Rx ({formatDate(lastRx.date)})
                </button>
              )}
              <button type="button" onClick={() => setTemplateModal("medicine")} className="btn-secondary btn-sm">
                Load template
              </button>
              {data.medicines.length > 0 && (
                <button type="button" onClick={() => saveTemplate("medicine")} className="btn-ghost btn-sm">
                  Save as template
                </button>
              )}
              {data.medicineHistory.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowHistory(!showHistory)}
                  aria-expanded={showHistory}
                  className="btn-ghost btn-sm"
                >
                  <History size={13} aria-hidden />
                  History ({data.medicineHistory.length})
                </button>
              )}
            </div>
          </div>
          {suggestedMedicineSets.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 bg-primary-50/50 px-3 py-2 text-[12px] dark:border-slate-800 dark:bg-primary-500/5">
              <span className="font-semibold text-slate-700 dark:text-slate-200">Your sets for this visit:</span>
              {suggestedMedicineSets.map(({ template, because }) => (
                <button key={template.id} type="button" onClick={() => appendMedicines(template.medicines!)} title={template.medicines!.map((m) => m.name).join(", ")} className="rounded-full border border-primary-200 bg-white px-2.5 py-0.5 font-medium text-primary-800 hover:bg-primary-50 dark:border-primary-500/40 dark:bg-slate-900 dark:text-primary-200">
                  + {template.name} <span className="font-normal text-slate-500">({template.medicines!.length} medicines, for {because})</span>
                </button>
              ))}
            </div>
          )}
          <MedicineTable
            medicines={data.medicines}
            onChange={(medicines) => setData({ ...data, medicines })}
            draft={draft}
            onDraftChange={setDraft}
            medicineOptions={options.medicines}
            dosageOptions={options.medicineDosages}
            mealOptions={options.medicineMeals}
            durationOptions={options.medicineDurations}
            language={options.rxLanguage}
          />
          <InteractionPanel
            patient={{ id: patient.id, gender: patient.gender, age: patient.age, currentMedicines: patient.currentMedicines ?? [], drugAllergies: patient.drugAllergies ?? [], pregnancyStatus: patient.pregnancyStatus ?? null, pregnancyNotedAt: patient.pregnancyNotedAt ?? null }}
            medicines={data.medicines.map((m) => ({ name: m.name, dose: taperSteps(m)[0]?.dose ?? m.dose }))}
            draftName={draft.name}
            medicalHistory={data.medicalHistory}
            weight={data.vitals.weight}
            recent={recent}
            anaesthetic={anaesthetic}
          />
          {showHistory && data.medicineHistory.length > 0 && (
            <div className="max-h-56 space-y-2 overflow-y-auto border-t border-slate-100 p-3 dark:border-slate-800">
              {[...data.medicineHistory].reverse().map((entry, i) => (
                <div key={i} className="rounded-md border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-900/70">
                  <div className="mb-1 flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-500">{formatDate(entry.date)}</span>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm("Load this medication set? Current medicines will be replaced.")) {
                          setData({ ...data, medicines: entry.medicines });
                        }
                      }}
                      className="btn-secondary btn-sm text-[11px]"
                    >
                      Load
                    </button>
                  </div>
                  <ul className="space-y-0.5">
                    {entry.medicines.map((med, j) => (
                      <li key={j} className="text-[11px] text-slate-600 dark:text-slate-300">
                        {med.dosage_type && `[${med.dosage_type}] `}
                        {med.name}
                        {" · "}
                        {isTapered(med) ? formatTaperSummary(med) : [med.dose, med.duration].filter(Boolean).join(" · ")}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Advice */}
        <section id="rx-card-advice" className="rx-card" data-rx-field="advice">
          <div className="rx-card-header">
            <ClipboardList size={15} className="text-primary-600" aria-hidden />
            <h2 className="rx-card-title">Advice</h2>
            <div className="ml-auto flex flex-wrap items-center gap-1.5">
              <button type="button" onClick={() => setTemplateModal("advice")} className="btn-secondary btn-sm">
                Load template
              </button>
              {data.suggestions.length > 0 && (
                <>
                  <button type="button" onClick={() => saveTemplate("advice")} className="btn-ghost btn-sm">
                    Save as template
                  </button>
                  <button type="button" onClick={() => setData({ ...data, suggestions: [] })} className="btn-ghost btn-sm">
                    Clear
                  </button>
                </>
              )}
            </div>
          </div>
          <div className="space-y-3 p-4">
            {suggestedAdviceSets.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-primary-50/50 px-3 py-2 text-[12px] dark:bg-primary-500/5">
                <span className="font-semibold text-slate-700 dark:text-slate-200">Aftercare for this visit:</span>
                {suggestedAdviceSets.map(({ template, because }) => (
                  <button
                    key={template.id}
                    type="button"
                    onClick={() => setData({ ...data, suggestions: [...data.suggestions, ...template.suggestions!.filter((a) => !hasAdvice(a))] })}
                    title={template.suggestions!.map((a) => a.name).join("\n")}
                    className="rounded-full border border-primary-200 bg-white px-2.5 py-0.5 font-medium text-primary-800 hover:bg-primary-50 dark:border-primary-500/40 dark:bg-slate-900 dark:text-primary-200"
                  >
                    + {template.name} <span className="font-normal text-slate-500">({template.suggestions!.length} lines, for {because})</span>
                  </button>
                ))}
              </div>
            )}
            {adviceTypes.length > 0 && (
              <div className="max-h-72 space-y-3 overflow-y-auto pr-1">
                {adviceTypes.map((type) => {
                  const items = options.suggestions.filter((o) => o.type === type);
                  const allOn = items.every(hasAdvice);
                  return (
                    <div key={type}>
                      <div className="mb-1 flex items-center gap-2">
                        <span className="rx-label mb-0">{type.replace(/_/g, " ")}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setData({
                              ...data,
                              suggestions: allOn
                                ? data.suggestions.filter((s) => !items.some((o) => o.name === s.name && o.type === s.type))
                                : [...data.suggestions, ...items.filter((o) => !hasAdvice(o))],
                            })
                          }
                          className="text-[11px] font-medium text-primary-700 hover:underline dark:text-primary-300"
                        >
                          {allOn ? "Remove all" : "Add all"}
                        </button>
                      </div>
                      <div className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
                        {items.map((o) => (
                          <label
                            key={o.name}
                            className="flex cursor-pointer items-start gap-2 rounded px-1 py-0.5 text-[12.5px] text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/60"
                          >
                            <input
                              type="checkbox"
                              checked={hasAdvice(o)}
                              onChange={() => toggleAdvice(o)}
                              className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                            />
                            <span>{o.name}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {customAdviceItems.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {customAdviceItems.map((s) => (
                  <span
                    key={`${s.type}|${s.name}`}
                    className="inline-flex items-center gap-1 rounded-full bg-primary-50 py-0.5 pl-2.5 pr-1 text-[12px] text-primary-800 dark:bg-primary-500/15 dark:text-primary-200"
                  >
                    <span className="text-primary-500">{s.type.replace(/_/g, " ")}:</span> {s.name}
                    <button
                      type="button"
                      onClick={() => toggleAdvice(s)}
                      aria-label={`Remove ${s.name}`}
                      className="inline-flex h-4 w-4 items-center justify-center rounded-full text-[13px] leading-none opacity-60 hover:bg-black/10 hover:opacity-100"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
            <div className="flex items-center gap-2">
              <input
                id="rx-advice-custom"
                type="text"
                value={customAdvice.name}
                onChange={(e) => setCustomAdvice({ ...customAdvice, name: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addCustomAdvice();
                  }
                }}
                placeholder="Write your own advice and press Enter"
                aria-label="Custom advice"
                className="form-input min-w-0 flex-1 text-[12.5px]"
              />
              <input
                type="text"
                list="rx-advice-types"
                value={customAdvice.type}
                onChange={(e) => setCustomAdvice({ ...customAdvice, type: e.target.value })}
                placeholder="Group"
                aria-label="Advice group"
                className="form-input w-28 text-[12.5px]"
              />
              <datalist id="rx-advice-types">
                {adviceTypes.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
              <button type="button" onClick={addCustomAdvice} className="btn-secondary btn-sm">
                Add
              </button>
            </div>
          </div>
        </section>

        {/* Follow-up */}
        <section id="rx-card-followup" className="rx-card">
          <div className="rx-card-header">
            <CalendarClock size={15} className="text-primary-600" aria-hidden />
            <h2 className="rx-card-title">Follow-up, referral and note</h2>
          </div>
          <div className="grid gap-4 p-4 md:grid-cols-2">
            <div className="space-y-3.5">
              <div data-rx-field="nextVisit">
                <label htmlFor="next-visit-date" className="rx-label">
                  Next visit
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    id="next-visit-date"
                    type="date"
                    value={data.nextVisitDate}
                    onChange={(e) => setData({ ...data, nextVisitDate: e.target.value })}
                    className="form-input w-auto text-[12.5px]"
                  />
                  {followUps.map(([label, days]) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => setData({ ...data, nextVisitDate: addDays(days) })}
                      className={clsx("rx-chip", data.nextVisitDate === addDays(days) && "rx-chip-on")}
                    >
                      {label}
                    </button>
                  ))}
                  {data.nextVisitDate && (
                    <button type="button" onClick={() => setData({ ...data, nextVisitDate: "" })} className="text-[11px] text-slate-500 hover:underline">
                      Clear
                    </button>
                  )}
                </div>
              </div>
              <div data-rx-field="note">
                <label htmlFor="special-note" className="rx-label">
                  Special note <span className="font-normal normal-case text-slate-400">(printed in a box)</span>
                </label>
                <textarea
                  id="special-note"
                  rows={3}
                  value={data.specialNote}
                  placeholder="e.g. Extraction after HbA1c below 8%. Bring previous X-rays."
                  onChange={(e) => setData({ ...data, specialNote: e.target.value })}
                  className="form-input text-[12.5px]"
                />
              </div>
            </div>
            <div data-rx-field="referral" className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="rx-label mb-0">Referral</span>
                {hasReferral(data.referral) && (
                  <button
                    type="button"
                    onClick={() => setData({ ...data, referral: { ...EMPTY_REFERRAL } })}
                    className="text-[11px] text-slate-500 hover:underline"
                  >
                    Clear referral
                  </button>
                )}
              </div>
              <input
                id="referral-specialty"
                type="text"
                list="referral-specialties"
                value={data.referral.specialty}
                placeholder="Specialty, e.g. Oral & Maxillofacial Surgery"
                aria-label="Referral specialty"
                onChange={(e) => setData({ ...data, referral: { ...data.referral, specialty: e.target.value } })}
                className="form-input text-[12.5px]"
              />
              <datalist id="referral-specialties">
                {REFERRAL_SPECIALTIES.map((sp) => (
                  <option key={sp} value={sp} />
                ))}
              </datalist>
              <input
                id="referral-to"
                type="text"
                value={data.referral.to}
                placeholder="Refer to: doctor, hospital or clinic"
                aria-label="Refer to"
                onChange={(e) => setData({ ...data, referral: { ...data.referral, to: e.target.value } })}
                className="form-input text-[12.5px]"
              />
              <textarea
                id="referral-reason"
                rows={2}
                value={data.referral.reason}
                placeholder="Reason, e.g. Surgical removal of impacted 38"
                aria-label="Referral reason"
                onChange={(e) => setData({ ...data, referral: { ...data.referral, reason: e.target.value } })}
                className="form-input text-[12.5px]"
              />
            </div>
          </div>
        </section>
      </div>

      {/* ============ LIVE PREVIEW (this is what prints) ============ */}
      <div
        className={clsx(
          "rx-preview-shell min-w-0 flex-col overflow-hidden rounded-lg border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-950",
          hidden && !fullScreen ? "hidden print:block" : "flex",
          fullScreen
            ? "fixed inset-0 z-50 rounded-none"
            : side && "xl:sticky xl:top-[calc(56px_+_var(--eh,64px))] xl:max-h-[calc(100vh_-_72px_-_var(--eh,64px))]"
        )}
      >
        <div className="no-print flex flex-wrap items-center gap-1.5 border-b border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
          <span className="text-[13px] font-semibold text-slate-800 dark:text-slate-100">Live preview</span>
          <span
            className={clsx(
              "rounded-full px-2 py-0.5 text-[11px] font-medium",
              pages > 1
                ? "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"
                : "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
            )}
            title="Estimated for A4 paper"
          >
            {pages > 1 ? `About ${pages} pages` : "Fits on 1 page"}
          </span>
          <div className="ml-auto flex items-center gap-1">
            <button
              type="button"
              onClick={() => setFit(!fit)}
              className="btn-ghost btn-sm tabular-nums"
              title={fit ? "Show at actual size" : "Fit to the panel width"}
            >
              {fit ? `${Math.round(zoom * 100)}%` : "Fit width"}
            </button>
            {!fullScreen && (
              <button
                type="button"
                onClick={() => {
                  const next = position === "side" ? "below" : "side";
                  setPosition(next);
                  writePref("rx-preview-position", next);
                }}
                className="btn-icon hidden h-7 w-7 xl:inline-flex"
                title={position === "side" ? "Move preview below the editor" : "Move preview beside the editor"}
                aria-label={position === "side" ? "Move preview below the editor" : "Move preview beside the editor"}
              >
                {position === "side" ? <Rows2 size={14} /> : <Columns2 size={14} />}
              </button>
            )}
            <button
              type="button"
              onClick={() => setFullScreen(!fullScreen)}
              className="btn-icon h-7 w-7"
              title={fullScreen ? "Exit full screen (Esc)" : "Full screen preview"}
              aria-label={fullScreen ? "Exit full screen" : "Full screen preview"}
            >
              {fullScreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            </button>
            {!fullScreen && (
              <button
                type="button"
                onClick={() => {
                  setHidden(true);
                  writePref("rx-preview-hidden", "yes");
                }}
                className="btn-icon h-7 w-7"
                title="Hide preview"
                aria-label="Hide preview"
              >
                <EyeOff size={14} />
              </button>
            )}
            <button type="button" onClick={onPdf} disabled={!!sharing} className="btn-secondary btn-sm ml-1" title="Download this prescription as a PDF">
              <FileDown size={13} aria-hidden />
              {sharing === "pdf" ? "Making..." : "PDF"}
            </button>
            <button
              type="button"
              onClick={onWhatsApp}
              disabled={!!sharing}
              className="btn-secondary btn-sm"
              title={patient.phone ? `Send to ${patient.phone} on WhatsApp` : "Send on WhatsApp"}
            >
              <MessageCircle size={13} aria-hidden className="text-emerald-600" />
              {sharing === "whatsapp" ? "Preparing..." : "WhatsApp"}
            </button>
            <button type="button" onClick={() => window.print()} className="btn-primary btn-sm">
              <Printer size={13} aria-hidden />
              Print
            </button>
          </div>
        </div>
        {shareNote && (
          <div role="status" className="no-print flex flex-wrap items-center gap-2 border-b border-slate-200 bg-emerald-50 px-3 py-1.5 text-[12px] text-emerald-800 dark:border-slate-800 dark:bg-emerald-500/10 dark:text-emerald-200">
            <span>{shareNote.text}</span>
            {shareNote.url && (
              <>
                <button type="button" className="font-medium underline" onClick={() => navigator.clipboard?.writeText(shareNote.url!)}>
                  Copy link
                </button>
                <button type="button" className="font-medium underline" onClick={stopLinks}>
                  Turn off links
                </button>
              </>
            )}
            <button type="button" className="ml-auto" aria-label="Dismiss" onClick={() => setShareNote(null)}>
              ×
            </button>
          </div>
        )}
        <div ref={scrollRef} className="rx-preview-scroll min-h-0 flex-1 overflow-auto p-3">
          <PrescriptionPaper
            patient={patient}
            doctor={doctor}
            appointment={appointment}
            data={data}
            settings={settings}
            draftMedicine={draft.name.trim() ? draft : null}
            activeSection={active}
            onSectionClick={goTo}
            paperRef={paperRef}
            paperStyle={{ width: PAPER_WIDTH, zoom, margin: "0 auto" }}
          />
        </div>
        <p className="no-print border-t border-slate-200 bg-white px-3 py-1.5 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          Click any part of the paper to edit it. Faded rows are still being typed and will not print.
        </p>
      </div>

      {showPrevious && (
        <PreviousPrescriptions
          prescriptions={previousPrescriptions}
          currentMedicines={data.medicines}
          currentAdvice={data.suggestions}
          alerts={data.medicalHistory}
          onAddMedicines={appendMedicines}
          onAddAdvice={(items) =>
            setData({ ...data, suggestions: [...data.suggestions, ...items.filter((s) => !hasAdvice(s))] })
          }
          onClose={() => setShowPrevious(false)}
        />
      )}

      {templateModal && (
        <TemplateModal
          type={templateModal}
          onSelect={(items) => {
            if (templateModal === "medicine") appendMedicines(items);
            else
              setData({
                ...data,
                suggestions: [...data.suggestions, ...items.filter((s: SuggestionItem) => !hasAdvice(s))],
              });
          }}
          onClose={() => setTemplateModal(null)}
        />
      )}
    </div>
  );
}
