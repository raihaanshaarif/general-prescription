"use client";

import { useMemo, useState } from "react";
import {
  ClipboardList,
  FlaskConical,
  HeartPulse,
  MessageSquareText,
  Pill,
  Stethoscope,
  Syringe,
  Timer,
  Utensils,
} from "lucide-react";
import { SettingsListPage } from "@/components/settings/settings-list-page";
import MedicinesPage from "@/app/(dashboard)/dashboard/settings/medicines/page";
import PrescriptionTemplatesPage from "@/app/(dashboard)/dashboard/settings/prescription-templates/page";

const sections = [
  {
    id: "chief-complaints",
    label: "Chief Complaints",
    entity: "chief-complaints",
    description: "Manage common presentation complaints used in patient prescriptions.",
    icon: ClipboardList,
  },
  {
    id: "on-examination",
    label: "On Examination",
    entity: "on-examination",
    description: "Findings offered under On examination in the prescription editor.",
    icon: Stethoscope,
  },
  {
    id: "medical-history",
    label: "Medical History",
    entity: "medical-history",
    description: "Keep systemic alerts and medical history markers available for the Rx form.",
    icon: HeartPulse,
  },
  {
    id: "investigations",
    label: "Investigations",
    entity: "investigations",
    description: "Manage investigations, and which tests the chamber does itself and their price.",
    icon: FlaskConical,
  },
  {
    id: "diagnosis",
    label: "Diagnosis",
    entity: "diagnosis",
    description: "Diagnosis terms offered in the prescription editor, with optional groups.",
    icon: Stethoscope,
  },
  {
    id: "suggestions",
    label: "Advice",
    entity: "suggestions",
    description: "Advice lines for the prescription, grouped by general, diet, lifestyle and follow-up.",
    icon: MessageSquareText,
  },
  {
    id: "prescription-templates",
    label: "Rx Templates",
    entity: "prescription-templates",
    description: "Create reusable medicine and advice templates for fast prescription entry.",
    icon: Syringe,
  },
  {
    id: "medicine-dosages",
    label: "Medicine Dosages",
    entity: "medicine-dosages",
    description: "Manage dosage labels used within the prescription editor.",
    icon: Pill,
  },
  {
    id: "medicine-meals",
    label: "Meal Instructions",
    entity: "medicine-meals",
    description: "Meal timing options, in English and Bangla. New medicines start with After Meal or খাবার পরে, by the doctor's prescription language.",
    icon: Utensils,
  },
  {
    id: "medicine-durations",
    label: "Durations",
    entity: "medicine-durations",
    description: "Duration options for medicines, e.g. 7 days or ৭ দিন.",
    icon: Timer,
  },
  {
    id: "medicines",
    label: "Medicines",
    entity: "medicines",
    description: "Maintain the medicine master list with brand, generic, and company details.",
    icon: Pill,
  },
] as const;

/** mode "superadmin": the shared lists only (no clinic Rx templates), as kept by the super admin. */
export function PrescriptionDataShell({ mode = "clinic" }: { mode?: "clinic" | "superadmin" } = {}) {
  const [activeId, setActiveId] = useState("chief-complaints");
  const visibleSections = useMemo(
    () => (mode === "superadmin" ? sections.filter((section) => section.id !== "prescription-templates") : sections),
    [mode]
  );

  const activeSection = useMemo(
    () => visibleSections.find((section) => section.id === activeId) ?? visibleSections[0],
    [activeId, visibleSections]
  );

  const renderPanel = () => {
    if (activeSection.id === "suggestions") {
      return (
        <SettingsListPage
          title="Advice"
          entity="suggestions"
          hasType
          typeOptions={["general", "danger_signs", "dietary", "lifestyle", "follow_up"]}
        />
      );
    }

    if (activeSection.id === "medicines") {
      return <MedicinesPage />;
    }

    if (activeSection.id === "prescription-templates") {
      return <PrescriptionTemplatesPage />;
    }

    if (activeSection.id === "investigations") {
      return <SettingsListPage title="Investigations" entity="investigations" hasBilling />;
    }

    return (
      <SettingsListPage
        title={activeSection.label}
        entity={activeSection.entity}
      />
    );
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[300px_1fr] gap-6">
      <aside className="bento-card-premium p-3 h-fit xl:sticky xl:top-6 border border-slate-200/70 dark:border-slate-800/80 bg-white/80 dark:bg-slate-900/80 shadow-sm">
        <div className="mb-3 border-b border-slate-100 dark:border-slate-800/70 pb-3">
          <p className="text-[10px] uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
            Prescription Data
          </p>
          <h2 className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100 leading-tight">
            Manage prescription master data
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Select a section to update its records on the right.
          </p>
        </div>

        <nav className="space-y-1.5">
          {visibleSections.map((section) => {
            const Icon = section.icon;
            const isActive = section.id === activeSection.id;

            return (
              <button
                key={section.id}
                type="button"
                onClick={() => setActiveId(section.id)}
                className={`w-full rounded-xl border px-3 py-2.5 text-left transition-all ${
                  isActive
                    ? "border-primary-700 bg-primary-700/8 dark:border-primary-400 dark:bg-primary-700/12 shadow-sm"
                    : "border-transparent bg-white/70 hover:border-slate-200 hover:bg-slate-50 dark:bg-slate-900/70 dark:hover:border-slate-800 dark:hover:bg-slate-900"
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 rounded-lg bg-slate-100/90 p-2 text-slate-600 dark:bg-slate-800/80 dark:text-slate-200">
                    <Icon size={14} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{section.label}</p>
                    <p className="mt-0.5 text-[11px] leading-5 text-slate-500 dark:text-slate-400">{section.description}</p>
                  </div>
                </div>
              </button>
            );
          })}
        </nav>
      </aside>

      <section className="space-y-6">
        <div className="bento-card-premium p-4">
          <p className="text-[11px] uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
            Active section
          </p>
          <h3 className="mt-1 text-xl font-semibold text-slate-900 dark:text-slate-100">
            {activeSection.label}
          </h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {activeSection.description}
          </p>
        </div>

        <div className="bento-card-premium p-4">
          {renderPanel()}
        </div>
      </section>
    </div>
  );
}
