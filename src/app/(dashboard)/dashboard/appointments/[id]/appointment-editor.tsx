"use client";

import { QUIET_SAVE } from "@/components/live-refresh";
import type { Anaesthetic } from "@/lib/rx-safety";
import type { RxLanguage } from "@/lib/rx-language";
import type { PreviousPrescription } from "@/lib/previous-prescriptions";
import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useConfirm } from "@/components/confirm-dialog";
import { useToast } from "@/components/toast";
import { PrescriptionView } from "./prescription-view";
import {
  AlertTriangle,
  Check,
  FlaskConical,
  Loader2,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { investigationKey } from "@/lib/investigations";
import { formatCurrency, formatDate } from "@/lib/utils";
import Link from "next/link";
import { visitTypeBadge, visitTypeLabel } from "@/lib/visit-type";
import type {
  InvestigationItem,
  InvestigationOption,
  PendingInvestigation,
} from "@/lib/investigations";
import type { Vitals, Referral } from "@/lib/prescription-extras";
import type { TaperStep } from "@/lib/medicine-taper";
import { dateKey } from "@/lib/clinic-time";

export type { Medicine, SuggestionItem, PrescriptionData, MedicineHistoryEntry } from "@/lib/types";
import type { Medicine, PrescriptionData } from "@/lib/types";

export interface AppointmentEditorProps {
  appointment: {
    id: number;
    // The clinic's own appointment number (APPN), counted per clinic
    appointmentNo: number;
    status: string;
    datetime: string;
    department: string[];
    visitType: string;
    serial?: number | null;
    chamberId: number | null;
  };
  patient: {
    id: number;
    patientNo: number;
    name: string;
    gender: string;
    phone: string;
    address: string;
    bloodGroup: string;
    currentMedicines?: string[];
    drugAllergies?: string[];
    pregnancyStatus?: string | null;
    pregnancyNotedAt?: string | null;
    age: number | null;
  };
  doctor: {
    name: string;
    designation: string;
    signature?: string | null;
  };
  prescription: PrescriptionData;
  options: {
    chiefComplaints: string[];
    onExamination: string[];
    groups: Record<"chiefComplaints" | "onExamination" | "medicalHistory" | "diagnosis", Record<string, string>>;
    medicalHistory: string[];
    investigations: InvestigationOption[];
    diagnoses: string[];
    medicines: string[];
    medicineDosages: string[];
    medicineMeals: string[];
    medicineDurations: string[];
    /** The doctor's prescription language: the lists above are already only this language */
    rxLanguage: RxLanguage;
    suggestions: { name: string; type: string }[];
  };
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
  chambers: { id: number; name: string; isDefault: boolean }[];
  activeChamberId: number | null;
  pendingInvestigations: PendingInvestigation[];
  /** Date (YYYY-MM-DD) of the patient's previous visit, if any. */
  lastVisitDate: string | null;
  lastRx: { date: string; medicines: Medicine[] } | null;
  /** What the patient still owes across all bills */
  patientDue?: number;
  previousPrescriptions: PreviousPrescription[];
  /** Medical alerts written at the patient's earlier visits */
  earlierAlerts?: string[];
  /** False for staff and supervisors: they may change the appointment status but not the prescription. */
  canEditClinical?: boolean;
}

export function AppointmentEditor(props: AppointmentEditorProps) {
  const router = useRouter();
  const { confirm } = useConfirm();
  const { toast } = useToast();
  const [data, setData] = useState<PrescriptionData>(props.prescription);
  // The header's height feeds the sticky offsets of the panels below it (--eh)
  const headerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const apply = () => document.documentElement.style.setProperty("--eh", `${el.getBoundingClientRect().height}px`);
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => {
      ro.disconnect();
      document.documentElement.style.removeProperty("--eh");
    };
  }, []);
  const [status, setStatus] = useState(props.appointment.status);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  // Set when the paper was printed on this screen, to offer closing the visit
  const [printedAt, setPrintedAt] = useState<Date | null>(null);
  // Brief highlight on the save status after Ctrl+S
  const [flash, setFlash] = useState(false);

  // What the server has, to tell "saved" from "unsaved changes"
  const savedJson = useRef(JSON.stringify(props.prescription));
  const dataRef = useRef(data);
  dataRef.current = data;
  // Saves run one after another so an older autosave can never land after a newer one
  const saveQueue = useRef<Promise<unknown>>(Promise.resolve());
  const [saveState, setSaveState] = useState<
    "saved" | "dirty" | "saving" | "error"
  >("saved");
  const [savedAt, setSavedAt] = useState<Date | null>(null);

  /**
   * `merge` is for autosave while the doctor keeps typing: it must not put the
   * saved snapshot back into state, or it would undo what was typed meanwhile.
   */
  const persistPrescription = async (
    nextData: PrescriptionData,
    silent = false,
    merge = false,
  ): Promise<PrescriptionData> => {
    if (!silent) setSaving(true);
    setSaveState("saving");
    if (props.canEditClinical === false) {
      // Staff: only the appointment status is theirs to save
      try {
        if (status !== props.appointment.status) {
          const res = await fetch(`/api/appointments/${props.appointment.id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status }),
          });
          if (!res.ok) throw new Error(`Save failed (${res.status})`);
        }
        savedJson.current = JSON.stringify(nextData);
        setSavedAt(new Date());
        setSaveState("saved");
      } catch (e) {
        console.error(e);
        setSaveState("error");
      } finally {
        if (!silent) setSaving(false);
      }
      return nextData;
    }
    try {
      // Check if medicines changed — if so, add to history
      let updatedHistory = [...nextData.medicineHistory];
      const lastHistoryEntry = updatedHistory[updatedHistory.length - 1];
      const currentMedsJson = JSON.stringify(nextData.medicines);
      const lastMedsJson = lastHistoryEntry
        ? JSON.stringify(lastHistoryEntry.medicines)
        : "[]";

      if (nextData.medicines.length > 0 && currentMedsJson !== lastMedsJson) {
        const today = dateKey();
        // Don't add duplicate for same day — update it instead
        if (lastHistoryEntry && lastHistoryEntry.date === today) {
          updatedHistory[updatedHistory.length - 1] = {
            date: today,
            medicines: [...nextData.medicines],
          };
        } else {
          updatedHistory.push({
            date: today,
            medicines: [...nextData.medicines],
          });
        }
      }

      const res = await fetch(
        `/api/appointments/${props.appointment.id}/prescription`,
        {
          method: "PUT",
          // An autosave must not redraw the page under the doctor's hands
          headers: { "Content-Type": "application/json", ...(silent ? QUIET_SAVE : {}) },
          body: JSON.stringify({
            ...nextData,
            medicineHistory: updatedHistory,
            nextVisitDate: nextData.nextVisitDate || null,
          }),
        },
      );
      if (!res.ok) throw new Error(`Save failed (${res.status})`);

      if (status !== props.appointment.status) {
        const statusRes = await fetch(`/api/appointments/${props.appointment.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        });
        if (!statusRes.ok) throw new Error(`Status save failed (${statusRes.status})`);
      }

      const historyChanged =
        JSON.stringify(updatedHistory) !==
        JSON.stringify(nextData.medicineHistory);
      const finalData = historyChanged
        ? { ...nextData, medicineHistory: updatedHistory }
        : nextData;

      savedJson.current = JSON.stringify(finalData);
      setSavedAt(new Date());
      if (merge) {
        if (historyChanged)
          setData((current) => ({
            ...current,
            medicineHistory: updatedHistory,
          }));
        // Nothing typed since this save started
        if (JSON.stringify(dataRef.current) === JSON.stringify(nextData))
          setSaveState("saved");
        else setSaveState("dirty");
      } else {
        setData(finalData);
        setSaveState("saved");
      }
      return finalData;
    } catch (e) {
      console.error(e);
      setSaveState("error");
      return nextData;
    } finally {
      if (!silent) setSaving(false);
    }
  };

  // Autosave the prescription a moment after the doctor stops typing
  useEffect(() => {
    if (props.canEditClinical === false) return;
    if (JSON.stringify(data) === savedJson.current) return;
    setSaveState((s) => (s === "saving" ? s : "dirty"));
    const timer = setTimeout(() => {
      saveQueue.current = saveQueue.current.then(() => {
        if (JSON.stringify(dataRef.current) === savedJson.current) return;
        return persistPrescription(dataRef.current, true, true);
      });
    }, 1500);
    return () => clearTimeout(timer);
    // persistPrescription reads only refs and the current status
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  // Warn before closing the tab with changes that have not reached the server
  useEffect(() => {
    if (saveState === "saved") return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saveState]);

  // Ctrl/Cmd+S saves from anywhere on the screen, including inside a field
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "s") return;
      e.preventDefault();
      (document.activeElement as HTMLElement | null)?.blur?.();
      // Let a field that commits on blur (chips, medicine row) update state first
      setTimeout(() => {
        saveQueue.current = saveQueue.current
          .then(() => persistPrescription(dataRef.current, true, true))
          .then(() => {
            setFlash(true);
            setTimeout(() => setFlash(false), 1200);
          });
      }, 0);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  const currentKeys = new Set(data.investigations.map(investigationKey));
  const pendingCount = props.pendingInvestigations.filter(
    (p) => !currentKeys.has(investigationKey(p)),
  ).length;

  // The status is saved as soon as it changes; autosave only watches the prescription
  const changeStatus = async (next: string) => {
    const previous = status;
    setStatus(next);
    setSaveState("saving");
    try {
      const res = await fetch(`/api/appointments/${props.appointment.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      if (!res.ok) throw new Error(`Save failed (${res.status})`);
      setSavedAt(new Date());
      setSaveState(JSON.stringify(dataRef.current) === savedJson.current ? "saved" : "dirty");
    } catch (e) {
      console.error(e);
      setStatus(previous);
      setSaveState("error");
    }
  };

  const saveData = async (silent = false) => {
    await persistPrescription(data, silent);
    if (!silent) {
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2000);
    }
  };

  const handleDelete = async () => {
    const ok = await confirm({
      title: "Delete this appointment?",
      message: `${props.patient.name}'s appointment and its prescription will be deleted. This cannot be undone.`,
      confirmLabel: "Delete appointment",
      variant: "danger",
    });
    if (!ok) return;
    const res = await fetch(`/api/appointments/${props.appointment.id}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      toast("error", (await res.json().catch(() => null))?.error || "Could not delete this appointment");
      return;
    }
    router.push("/dashboard/appointments");
  };

  // What the server has: shown in the header, and in the bar at the foot of a phone screen
  const saveStatus = (
    <span
      role="status"
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11.5px] transition-colors duration-300 ${
        flash ? "bg-primary-50 dark:bg-primary-500/15" : ""
      } ${
        saveState === "error"
          ? "font-semibold text-red-600 dark:text-red-400"
          : saveState === "dirty"
            ? "text-amber-700 dark:text-amber-300"
            : "text-slate-500 dark:text-slate-400"
      }`}
    >
      {saveState === "saving" && (
        <>
          <Loader2 size={12} className="animate-spin" aria-hidden />{" "}
          Saving…
        </>
      )}
      {saveState === "dirty" && "Unsaved changes"}
      {saveState === "error" && "Could not save. Press Save to retry."}
      {saveState === "saved" && savedAt && (
        <>
          <Check size={12} className="text-emerald-600" aria-hidden />{" "}
          Saved{" "}
          {savedAt.toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </>
      )}
    </span>
  );
  const saveButton = (
    <button onClick={() => saveData()} disabled={saving} className="btn-secondary" title="Save (Ctrl+S)">
      <Save size={14} aria-hidden />
      {saving ? "Saving…" : "Save"}
    </button>
  );

  // Habits and family or environment notes are history, not dangers: they stay neutral so red keeps its meaning
  const isHistoryNote = (name: string) => /^(habits|environment and family)$/i.test(props.options.groups.medicalHistory[name] ?? "");
  // Alerts from earlier visits that this visit does not list
  const missingAlerts = (props.earlierAlerts ?? []).filter((a) => !data.medicalHistory.some((m) => m.toLowerCase() === a.toLowerCase()));

  // The paper fills a whole A4 page, so any spacing around it on paper pushes part of it onto a second page
  return (
    <div className="space-y-4 pb-16 xl:pb-0 print:space-y-0 print:pb-0">
      {/* Save Toast */}
      {savedToast && (
        <div
          role="status"
          className="fixed right-6 top-20 z-50 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-[13px] font-medium text-white shadow-popover"
        >
          <Check size={14} aria-hidden /> Saved
        </div>
      )}

      {props.canEditClinical === false && (
        <div
          role="note"
          className="no-print rounded-md border border-amber-200 bg-amber-50 px-3.5 py-2 text-[12.5px] text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
        >
          View only. Only a doctor or admin can change the
          prescription. You can still change the appointment status and print.
        </div>
      )}

      {/* Encounter header: who, then the details and alerts on a second row */}
      <div ref={headerRef} className="no-print card flex flex-col gap-1.5 px-4 py-2.5 xl:sticky xl:top-[56px] xl:z-20 xl:rounded-t-none xl:shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 max-sm:contents">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-slate-100 text-[13px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              {props.patient.name
                .split(" ")
                .map((w) => w[0])
                .slice(0, 2)
                .join("")
                .toUpperCase()}
            </span>
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <h1 className="truncate text-[16px] font-semibold text-slate-900 dark:text-slate-100">
                {props.patient.name}
              </h1>
              <span
                className="badge badge-neutral shrink-0 whitespace-nowrap font-mono"
                title="Patient ID"
              >
                PIDN-{props.patient.patientNo}
              </span>
              <span
                className="badge badge-neutral shrink-0 whitespace-nowrap font-mono"
                title="Appointment ID"
              >
                APPN-{props.appointment.appointmentNo}
              </span>
              {props.appointment.serial != null && (
                <span
                  className="badge badge-neutral shrink-0 whitespace-nowrap font-mono"
                  title="Serial number for this doctor on this day"
                >
                  SL {props.appointment.serial}
                </span>
              )}
              <span
                className={`${visitTypeBadge(props.appointment.visitType)} shrink-0 whitespace-nowrap`}
              >
                {visitTypeLabel(props.appointment.visitType)}
              </span>
              {!!props.patientDue && (
                <Link
                  href={`/dashboard/patients/${props.patient.id}/ledger`}
                  className="badge badge-danger shrink-0 whitespace-nowrap hover:underline"
                  title="Total unpaid amount of this patient. Click to open the ledger."
                >
                  Due {formatCurrency(props.patientDue)}
                </Link>
              )}
            </div>
          </div>

          <div className="flex min-w-0 flex-wrap items-center gap-2 max-sm:order-4 max-sm:justify-end max-sm:pt-1">
            {saveStatus}
            {saveButton}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pl-12 max-sm:contents">
          <div className="flex min-w-0 flex-1 basis-[24rem] max-sm:order-2 max-sm:basis-auto flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-slate-500 dark:text-slate-400">
            <span>
              {[
                props.patient.age != null ? `${props.patient.age} yrs` : null,
                props.patient.gender || null,
                props.patient.bloodGroup
                  ? `Blood ${props.patient.bloodGroup}`
                  : null,
                props.patient.phone || null,
                props.doctor.name ? `with ${props.doctor.name}` : null,
                props.lastVisitDate
                  ? `last visit ${formatDate(props.lastVisitDate)}`
                  : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
            {data.medicalHistory.map((alert) =>
              isHistoryNote(alert) ? (
                <span key={alert} className="badge badge-neutral" title={`Medical history: ${alert}`}>
                  {alert}
                </span>
              ) : (
                <span
                  key={alert}
                  className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700 dark:bg-red-500/15 dark:text-red-300"
                  title={`Medical alert: ${alert}`}
                >
                  <AlertTriangle size={11} aria-hidden className="shrink-0" />
                  {alert}
                </span>
              ),
            )}
            {missingAlerts.length > 0 && props.canEditClinical !== false && (
              <span className="inline-flex flex-wrap items-center gap-1.5 text-[11.5px] text-amber-800 dark:text-amber-300">
                <span className="font-semibold">Earlier visits:</span>
                {missingAlerts.join(", ")}
                <button
                  type="button"
                  onClick={() => setData({ ...data, medicalHistory: [...data.medicalHistory, ...missingAlerts] })}
                  className="btn-secondary btn-sm h-6 px-2 text-[11px]"
                >
                  <Plus size={11} aria-hidden /> Add to this visit
                </button>
              </span>
            )}
            {pendingCount > 0 && (
              <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                <FlaskConical size={11} aria-hidden />
                {pendingCount} test result{pendingCount > 1 ? "s" : ""} pending
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 max-sm:order-3">
            <label className="sr-only" htmlFor="appointment-status">
              Appointment status
            </label>
            <select
              id="appointment-status"
              value={status}
              onChange={(e) => changeStatus(e.target.value)}
              className="form-input w-auto min-w-[120px]"
            >
              <option value="Pending">Pending</option>
              <option value="Confirmed">Confirmed</option>
              <option value="InProgress">Processing</option>
              <option value="Completed">Completed</option>
              <option value="Cancelled">Cancelled</option>
            </select>
            {printedAt && status !== "Completed" && status !== "Cancelled" && (
              <span className="inline-flex items-center gap-2 whitespace-nowrap text-[12px] text-slate-500 dark:text-slate-400">
                Printed{" "}
                {printedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                <button
                  type="button"
                  onClick={() => changeStatus("Completed")}
                  className="btn-secondary btn-sm"
                >
                  <Check size={13} aria-hidden />
                  Mark completed
                </button>
              </span>
            )}
          </div>
        </div>
      </div>

      <PrescriptionView
          pendingInvestigations={props.pendingInvestigations}
          lastRx={props.lastRx}
          previousPrescriptions={props.previousPrescriptions}
          patient={props.patient}
          doctor={props.doctor}
          appointment={props.appointment}
          data={data}
          setData={setData}
          options={props.options}
          settings={props.settings}
          onPrinted={() => setPrintedAt(new Date())}
          mobileStatus={
            <>
              {/* The header's copy is the one announced */}
              <span aria-hidden>{saveStatus}</span>
              {saveButton}
            </>
          }
          onBeforeShare={async () => {
            if (props.canEditClinical !== false && saveState !== "saved") await persistPrescription(data, true);
          }}
        />

      <div className="no-print flex justify-end border-t border-slate-200 pt-3 dark:border-slate-800">
        <button type="button" onClick={handleDelete} className="btn-ghost btn-sm text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-500/10">
          <Trash2 size={13} aria-hidden /> Delete appointment
        </button>
      </div>
    </div>
  );
}
