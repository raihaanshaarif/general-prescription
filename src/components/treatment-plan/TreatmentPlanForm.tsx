"use client";
import { useState } from "react";
import Link from "next/link";
import {
  CheckCheck,
  X,
  RotateCcw,
  RotateCw,
  RefreshCw,
  Radiation,
  Tag,
  CalendarPlus,
  Leaf,
  CreditCard,
  Eye,
  LayoutList,
  Save,
} from "lucide-react";
import { TeethChart } from "@/components/teeth-chart";
import { useToast } from "@/components/toast";
import { usePrescriptionState } from "@/lib/usePrescriptionState";
import type { PrescriptionData } from "@/lib/types";
import type { InvestigationOption } from "@/lib/investigations";
import { getTeethByQuadrant } from "@/lib/prescription-mappers";
import DiagnosisTab from "./tabs/DiagnosisTab.tsx";
import TreatmentTab from "./tabs/TreatmentTab.tsx";
import OverviewTab from "./tabs/OverviewTab.tsx";
import { useRouter } from "next/navigation";
import type { PatientHistory, UnfinishedTreatment } from "@/lib/tooth-history";
import { PreviousVisits, UnfinishedBanner } from "./PatientHistory";

interface TreatmentPlanFormProps {
  initialData: PrescriptionData;
  appointmentId: number;
  options: {
    chiefComplaints: string[];
    medicalHistory: string[];
    dentalHistory: string[];
    investigations: InvestigationOption[];
    diagnoses: string[];
    treatmentPlans: string[];
    planRecordsSets: string[];
    recordSets: string[];
  };
  onSave?: (data: PrescriptionData) => Promise<void>;
  /** Earlier visits of this patient */
  history?: PatientHistory;
}

export default function TreatmentPlanForm({
  initialData,
  appointmentId,
  options,
  onSave,
  history,
}: TreatmentPlanFormProps) {
  const { toast } = useToast();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<
    "diagnosis" | "treatment" | "overview"
  >("diagnosis");
  const [saving, setSaving] = useState(false);

  const state = usePrescriptionState({
    initialData,
    appointmentId,
    onAutoSave: onSave,
  });

  // Unfinished work from earlier visits, minus what is already taken up today or closed just now
  const [closedKeys, setClosedKeys] = useState<string[]>([]);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const unfinishedKey = (u: UnfinishedTreatment) => `${u.appointmentId}|${u.name}|${u.status}`;
  const todayTreatments = state.treatment.state.timeline.flatMap((item) => (item.type === "visit" ? item.data.treatments : []));
  const unfinished = (history?.unfinished || []).filter(
    (u) =>
      !closedKeys.includes(unfinishedKey(u)) &&
      !u.teeth.every((tooth) =>
        todayTreatments.some((t) => t.name.trim().toLowerCase() === u.name.toLowerCase() && t.teeth.includes(tooth))
      )
  );

  const continueToday = (u: UnfinishedTreatment) => {
    state.treatment.addTreatmentForTeeth(u.name, u.teeth, "in_progress");
    setActiveTab("treatment");
    toast("success", `${u.name} added to today's treatment. Set its status and press Save.`);
  };

  const closeUnfinished = async (u: UnfinishedTreatment, status: "completed" | "discontinued", note?: string) => {
    setBusyKey(unfinishedKey(u));
    try {
      const res = await fetch(`/api/appointments/${u.appointmentId}/treatment-status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: u.name, teeth: u.teeth, status, note }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || "Could not update the treatment");
      setClosedKeys((keys) => [...keys, unfinishedKey(u)]);
      toast("success", status === "completed" ? `${u.name} marked as done` : `${u.name} marked as discontinued`);
      router.refresh();
    } catch (error: any) {
      toast("error", error.message);
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveTreatment = async () => {
    if (!state.treatment.state.timeline.some((item) => item.type === "visit" && item.data.treatments.length > 0)) {
      toast("error", "Please add at least one treatment");
      return;
    }

    setSaving(true);
    try {
      await state.performSave();
      toast("success", "Treatment plan saved successfully");
    } catch (error) {
      console.error("Failed to save treatment:", error);
      toast("error", "Failed to save treatment");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveDiagnosis = async () => {
    const hasConditions = Object.keys(state.diagnosis.state.conditions).length > 0;
    if (!hasConditions) {
      toast("error", "Please select a condition for the teeth");
      return;
    }

    setSaving(true);
    try {
      await state.performSave();
      toast("success", "Diagnosis saved successfully");
    } catch (error) {
      console.error("Failed to save diagnosis:", error);
      toast("error", "Failed to save diagnosis");
    } finally {
      setSaving(false);
    }
  };

  const tabs = [
    {
      id: "diagnosis",
      label: "Diagnosis",
      component: (
        <DiagnosisTab
          history={history}
          state={state}
          options={options}
          teethType={state.teethType}
        />
      ),
    },
    {
      id: "treatment",
      label: "Treatment",
      component: <TreatmentTab history={history} state={state} options={options} appointmentId={appointmentId} />,
    },
    {
      id: "overview",
      label: "Overview",
      component: <OverviewTab state={state} options={options} />,
    },
  ];

  const hasAnyTreatment = state.treatment.state.timeline.some((item) => item.type === "visit" && item.data.treatments.length > 0);
  const hasConditions = Object.keys(state.diagnosis.state.conditions).length > 0;

  const showVisits = !!history && history.visits.length > 0;

  return (
    <div className="space-y-4">
      <UnfinishedBanner items={unfinished} busyKey={busyKey} onContinue={continueToday} onMarkDone={(u) => closeUnfinished(u, "completed")} onDiscontinue={(u, note) => closeUnfinished(u, "discontinued", note)} />
      <div className={showVisits ? "grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]" : undefined}>
    <div className="min-w-0 space-y-4">
      {/* Tab bar: tabs and their buttons share one row when there is room, and the buttons drop to a
          second row when there is not (the previous-visits panel makes this column narrow). The bar
          grows with its content, so nothing is ever drawn over anything else. */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg border border-slate-200 bg-white px-3 py-1 shadow-card dark:border-slate-800 dark:bg-slate-900">
        <div className="flex shrink-0 flex-wrap">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              aria-pressed={activeTab === tab.id}
              className={`whitespace-nowrap border-b-2 px-3 py-2 text-[13px] transition-colors xl:px-4 ${
                activeTab === tab.id
                  ? "border-primary-600 font-semibold text-primary-700 dark:border-primary-400 dark:text-primary-300"
                  : "border-transparent font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab-specific action buttons - responsive */}
        {activeTab === "diagnosis" && (
          <div className="ml-auto flex flex-wrap items-center justify-end gap-1 py-1">
            <button
              onClick={state.diagnosis.selectAll}
              className="btn-ghost btn-sm h-7 px-2 text-[12px]"
            >
              <CheckCheck size={13} /> Select All
            </button>
            <button
              onClick={state.diagnosis.deselectAll}
              className="btn-ghost btn-sm h-7 px-2 text-[12px]"
            >
              <X size={13} /> Deselect
            </button>
            <button
              onClick={state.diagnosis.undo}
              disabled={state.diagnosis.state.history.length === 0}
              className="btn-ghost btn-sm h-7 px-2 text-[12px] disabled:opacity-40"
            >
              <RotateCcw size={13} /> Undo
            </button>
            <button
              onClick={state.diagnosis.redo}
              disabled={state.diagnosis.state.future.length === 0}
              className="btn-ghost btn-sm h-7 px-2 text-[12px] disabled:opacity-40"
            >
              <RotateCw size={13} /> Redo
            </button>
            <button
              onClick={state.diagnosis.resetAll}
              className="btn-ghost btn-sm h-7 px-2 text-[12px]"
            >
              <RefreshCw size={13} /> Reset
            </button>
            <button
              onClick={handleSaveDiagnosis}
              disabled={saving || !hasConditions}
              className="btn-primary btn-sm h-7 px-2.5 text-[12px] xl:ml-2"
            >
              <Save size={13} /> {saving ? "Saving..." : "Save"}
            </button>
          </div>
        )}

        {activeTab === "treatment" && (
          <div className="ml-auto flex flex-wrap items-center justify-end gap-1 py-1">
            <button
              onClick={state.treatment.selectAll}
              className="btn-ghost btn-sm h-7 px-2 text-[12px]"
            >
              <CheckCheck size={13} /> Select All
            </button>
            <button
              onClick={state.treatment.deselectAll}
              className="btn-ghost btn-sm h-7 px-2 text-[12px]"
            >
              <X size={13} /> Deselect
            </button>
            <button
              onClick={state.treatment.resetAll}
              className="btn-ghost btn-sm h-7 px-2 text-[12px]"
            >
              <RefreshCw size={13} /> Reset
            </button>
            <button
              onClick={handleSaveTreatment}
              disabled={saving || !hasAnyTreatment}
              className="btn-primary btn-sm h-7 px-2.5 text-[12px] md:ml-2"
            >
              <Save size={13} /> {saving ? "Saving..." : "Save"}
            </button>
          </div>
        )}
      </div>

      {/* Tab content */}
      <div>
        {tabs.find((tab) => tab.id === activeTab)?.component}
      </div>

      {/* Save indicator */}
      <div className="text-right text-[12px] text-slate-500 dark:text-slate-400" aria-live="polite">
        {state.isSaving ? "Saving..." : `Last saved: ${state.lastSaveTime.toLocaleTimeString()}`}
      </div>
    </div>
      {showVisits && <PreviousVisits visits={history!.visits} />}
      </div>
    </div>
  );
}
