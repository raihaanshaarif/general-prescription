"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ClipboardList,
  FlaskConical,
  HeartPulse,
  ListChecks,
  MessageSquareText,
  Pill,
  ShieldAlert,
  Stethoscope,
  Syringe,
  Timer,
  Utensils,
} from "lucide-react";
import { SettingsListPage } from "@/components/settings/settings-list-page";
import { useListAccess } from "@/components/settings/use-list-access";
import MedicinesPage from "@/app/(dashboard)/dashboard/settings/medicines/page";
import PrescriptionTemplatesPage from "@/app/(dashboard)/dashboard/settings/prescription-templates/page";
import { DIAGNOSIS_CATEGORIES, TREATMENT_CATEGORIES, TREATMENT_CATEGORY_LABELS } from "@/lib/teeth";

function DiagnosisCategoryPanel() {
  const [items, setItems] = useState<{ id: number; name: string; category?: string | null }[]>([]);
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [loading, setLoading] = useState(true);
  const access = useListAccess("diagnosis");

  const fetchItems = async () => {
    const res = await fetch("/api/settings/diagnosis");
    const data = await res.json();
    setItems(Array.isArray(data) ? data : []);
    setLoading(false);
  };

  useEffect(() => {
    fetchItems();
  }, []);

  const categories = useMemo(
    () => ["All", ...Object.keys(DIAGNOSIS_CATEGORIES)],
    []
  );

  const getCategoryForItem = (item: { name: string; category?: string | null }) => {
    if (item.category?.trim()) return item.category.trim();

    const normalizedName = item.name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    for (const [category, options] of Object.entries(DIAGNOSIS_CATEGORIES)) {
      const matched = options.some((option) => {
        const normalizedOption = option.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
        return normalizedOption === normalizedName;
      });
      if (matched) return category;
    }

    return "Uncategorized";
  };

  const counts = useMemo(() => {
    const map = Object.fromEntries(categories.map((cat) => [cat, 0]));
    for (const item of items) {
      const key = getCategoryForItem(item);
      if (map[key] !== undefined) map[key] += 1;
      else map[key] = 1;
    }
    return map;
  }, [categories, items]);

  const visibleItems = useMemo(() => {
    if (selectedCategory === "All") return items;
    return items.filter((item) => getCategoryForItem(item) === selectedCategory);
  }, [items, selectedCategory]);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;

    const res = await fetch("/api/settings/diagnosis", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newName.trim(), category: newCategory || undefined }),
    });
    if (!res.ok) {
      alert((await res.json().catch(() => null))?.error || "Could not add this item");
      return;
    }

    setNewName("");
    setNewCategory("");
    fetchItems();
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[280px_1fr] gap-6">
      <aside className="rounded-xl border border-slate-200/70 bg-slate-50/70 p-3 dark:border-slate-800/80 dark:bg-slate-900/70">
        <p className="px-1 text-[10px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
          Diagnosis categories
        </p>
        <p className="mt-2 px-1 text-sm text-slate-500 dark:text-slate-400">
          Select a category to filter the diagnosis list on the right.
        </p>

        <nav className="mt-4 space-y-1.5">
          {categories.map((category) => {
            const isActive = selectedCategory === category;
            return (
              <button
                key={category}
                type="button"
                onClick={() => {
                  setSelectedCategory(category);
                  if (category !== "All") setNewCategory(category);
                }}
                className={`w-full rounded-xl border px-3 py-2 text-left transition-all ${
                  isActive
                    ? "border-primary-700 bg-primary-700/8 dark:border-primary-400 dark:bg-primary-700/12"
                    : "border-transparent bg-white/80 hover:border-slate-200 hover:bg-slate-100 dark:bg-slate-900/70 dark:hover:border-slate-800 dark:hover:bg-slate-900"
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{category}</span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600 dark:bg-slate-800/80 dark:text-slate-200">
                    {counts[category] ?? 0}
                  </span>
                </div>
              </button>
            );
          })}
        </nav>

        <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-white/80 p-3 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-400">
          Stored in: diagnosis table via /api/settings/diagnosis
        </div>
      </aside>

      <section className="rounded-xl border border-slate-200/70 bg-white/80 p-4 shadow-sm dark:border-slate-800/80 dark:bg-slate-900/80">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-3 dark:border-slate-800/70 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[10px] uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Category-wise diagnosis</p>
            <h3 className="mt-1 text-xl font-semibold text-slate-900 dark:text-slate-100">{selectedCategory === "All" ? "All diagnosis records" : `${selectedCategory} diagnosis`}</h3>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Choose a category from the sidebar to show only that group of diagnosis values on the right.</p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:bg-slate-800/80 dark:text-slate-200">
            {visibleItems.length} shown
          </span>
        </div>

        {access.canAdd ? (
        <form onSubmit={handleAdd} className="mt-4 flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-900/70 sm:flex-row">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="form-input flex-1"
            placeholder="Add a new diagnosis value..."
          />
          <select
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            className="form-input w-full sm:w-56"
          >
            <option value="">Select parent category (optional)</option>
            {Object.keys(DIAGNOSIS_CATEGORIES).map((category) => (
              <option key={category} value={category}>{category}</option>
            ))}
          </select>
          <button type="submit" className="btn-primary whitespace-nowrap">Add diagnosis</button>
        </form>
        ) : access.readOnlyNote ? (
          <p className="mt-4 rounded-xl border border-slate-200 bg-slate-50/80 p-3 text-[13px] text-slate-500 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-400">{access.readOnlyNote}</p>
        ) : null}

        <div className="mt-4 flex flex-wrap gap-2">
          {loading ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">Loading diagnosis data...</p>
          ) : visibleItems.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">No diagnosis items found for this category yet.</p>
          ) : (
            visibleItems.map((item) => {
              const categoryLabel = getCategoryForItem(item);
              return (
                <span
                  key={item.id}
                  className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-100"
                >
                  {item.name}
                  {categoryLabel && categoryLabel !== "Uncategorized" ? (
                    <span className="ml-2 rounded-full bg-slate-200 px-2 py-0.5 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-200">{categoryLabel}</span>
                  ) : null}
                </span>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}

function TreatmentPlanCategoryPanel() {
  const [items, setItems] = useState<{ id: number; name: string; category?: string | null }[]>([]);
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [loading, setLoading] = useState(true);
  const access = useListAccess("treatment-plans");

  const fetchItems = async () => {
    const res = await fetch("/api/settings/treatment-plans");
    const data = await res.json();
    setItems(Array.isArray(data) ? data : []);
    setLoading(false);
  };

  useEffect(() => {
    fetchItems();
  }, []);

  const categories = useMemo(
    () => ["All", ...Object.values(TREATMENT_CATEGORY_LABELS)],
    []
  );

  const getCategoryForItem = (item: { name: string; category?: string | null }) => {
    if (item.category?.trim()) return item.category.trim();

    const normalizedName = item.name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    for (const [categoryKey, options] of Object.entries(TREATMENT_CATEGORIES)) {
      const label = TREATMENT_CATEGORY_LABELS[categoryKey] ?? categoryKey;
      const matched = options.some((option) => {
        const normalizedOption = option.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
        return normalizedOption === normalizedName;
      });
      if (matched) return label;
    }

    return "Uncategorized";
  };

  const counts = useMemo(() => {
    const map = Object.fromEntries(categories.map((cat) => [cat, 0]));
    for (const item of items) {
      const key = getCategoryForItem(item);
      if (map[key] !== undefined) map[key] += 1;
      else map[key] = 1;
    }
    return map;
  }, [categories, items]);

  const visibleItems = useMemo(() => {
    if (selectedCategory === "All") return items;
    return items.filter((item) => getCategoryForItem(item) === selectedCategory);
  }, [items, selectedCategory]);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;

    const res = await fetch("/api/settings/treatment-plans", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newName.trim(), category: newCategory || undefined }),
    });
    if (!res.ok) {
      alert((await res.json().catch(() => null))?.error || "Could not add this item");
      return;
    }

    setNewName("");
    setNewCategory("");
    fetchItems();
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[280px_1fr] gap-6">
      <aside className="rounded-xl border border-slate-200/70 bg-slate-50/70 p-3 dark:border-slate-800/80 dark:bg-slate-900/70">
        <p className="px-1 text-[10px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Treatment plan categories</p>
        <p className="mt-2 px-1 text-sm text-slate-500 dark:text-slate-400">Select a category to filter the treatment plan list on the right.</p>

        <nav className="mt-4 space-y-1.5">
          {categories.map((category) => {
            const isActive = selectedCategory === category;
            return (
              <button
                key={category}
                type="button"
                onClick={() => {
                  setSelectedCategory(category);
                  if (category !== "All") setNewCategory(category);
                }}
                className={`w-full rounded-xl border px-3 py-2 text-left transition-all ${
                  isActive
                    ? "border-primary-700 bg-primary-700/8 dark:border-primary-400 dark:bg-primary-700/12"
                    : "border-transparent bg-white/80 hover:border-slate-200 hover:bg-slate-100 dark:bg-slate-900/70 dark:hover:border-slate-800 dark:hover:bg-slate-900"
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{category}</span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600 dark:bg-slate-800/80 dark:text-slate-200">{counts[category] ?? 0}</span>
                </div>
              </button>
            );
          })}
        </nav>

        <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-white/80 p-3 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-400">Stored in: treatment_plans table via /api/settings/treatment-plans</div>
      </aside>

      <section className="rounded-xl border border-slate-200/70 bg-white/80 p-4 shadow-sm dark:border-slate-800/80 dark:bg-slate-900/80">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-3 dark:border-slate-800/70 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[10px] uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Category-wise treatment plans</p>
            <h3 className="mt-1 text-xl font-semibold text-slate-900 dark:text-slate-100">{selectedCategory === "All" ? "All treatment plans" : `${selectedCategory} treatment plans`}</h3>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Choose a category from the sidebar to show only that group of treatment plan values on the right.</p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:bg-slate-800/80 dark:text-slate-200">{visibleItems.length} shown</span>
        </div>

        {access.canAdd ? (
        <form onSubmit={handleAdd} className="mt-4 flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-900/70 sm:flex-row">
          <input type="text" value={newName} onChange={(e) => setNewName(e.target.value)} className="form-input flex-1" placeholder="Add a new treatment plan value..." />
          <select value={newCategory} onChange={(e) => setNewCategory(e.target.value)} className="form-input w-full sm:w-56">
            <option value="">Select parent category (optional)</option>
            {Object.values(TREATMENT_CATEGORY_LABELS).map((category) => (
              <option key={category} value={category}>{category}</option>
            ))}
          </select>
          <button type="submit" className="btn-primary whitespace-nowrap">Add treatment plan</button>
        </form>
        ) : access.readOnlyNote ? (
          <p className="mt-4 rounded-xl border border-slate-200 bg-slate-50/80 p-3 text-[13px] text-slate-500 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-400">{access.readOnlyNote}</p>
        ) : null}

        <div className="mt-4 flex flex-wrap gap-2">
          {loading ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">Loading treatment plan data...</p>
          ) : visibleItems.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">No treatment plan items found for this category yet.</p>
          ) : (
            visibleItems.map((item) => {
              const categoryLabel = getCategoryForItem(item);
              return (
                <span key={item.id} className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-100">
                  {item.name}
                  {categoryLabel && categoryLabel !== "Uncategorized" ? (
                    <span className="ml-2 rounded-full bg-slate-200 px-2 py-0.5 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-200">{categoryLabel}</span>
                  ) : null}
                </span>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}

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
    id: "dental-history",
    label: "Dental History",
    entity: "dental-history",
    description: "Track dental history terms used in the consultation and treatment workflow.",
    icon: ShieldAlert,
  },
  {
    id: "investigations",
    label: "Investigations",
    entity: "investigations",
    description: "Manage investigations and whether each one asks for teeth (e.g. IOPA X-ray) or a jaw on the prescription.",
    icon: FlaskConical,
  },
  {
    id: "diagnosis",
    label: "Diagnosis",
    entity: "diagnosis",
    description: "Configure diagnosis terms for the prescription and billing workflow.",
    icon: Stethoscope,
  },
  {
    id: "treatment-plans",
    label: "Treatment Plans",
    entity: "treatment-plans",
    description: "Maintain treatment plan labels used across appointments and ledgers.",
    icon: ListChecks,
  },
  {
    id: "suggestions",
    label: "Advice",
    entity: "suggestions",
    description: "Advice lines for the prescription, grouped by oral hygiene, diet, lifestyle and follow-up.",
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
          typeOptions={["oral_hygiene", "dietary", "lifestyle", "post_operative", "follow_up"]}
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
      return <SettingsListPage title="Investigations" entity="investigations" hasToothMode />;
    }

    if (activeSection.id === "diagnosis") {
      return <DiagnosisCategoryPanel />;
    }

    if (activeSection.id === "treatment-plans") {
      return <TreatmentPlanCategoryPanel />;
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
