"use client";

import { GROUPED_LISTS } from "@/lib/shared-lists";
import { ImportNames } from "@/components/settings/import-names";
import { useState, useEffect } from "react";
import { Plus, Trash2, Settings, ArrowRight } from "lucide-react";
import { motion, type Variants } from "motion/react";
import { Pagination, usePagination } from "@/components/pagination";
import { INVESTIGATION_TOOTH_MODES, type InvestigationToothMode } from "@/lib/investigations";
import type { ItemScope } from "@/lib/shared-lists";
import { useListAccess, scopeLabel } from "@/components/settings/use-list-access";
import { LANGUAGE_LISTS, type RxLanguage } from "@/lib/rx-language";

const springTransition = {
  type: "spring" as const,
  stiffness: 300,
  damping: 25,
};

const staggerContainer: Variants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.06,
      delayChildren: 0.1,
    },
  },
};

const fadeInUp: Variants = {
  hidden: { opacity: 0, y: 20, scale: 0.96 },
  show: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: springTransition,
  },
};

interface SettingsListPageProps {
  title: string;
  entity: string;
  hasType?: boolean;
  typeOptions?: string[];
  /** Investigations only: lets each item choose whether the Rx editor asks for teeth or a jaw. */
  hasToothMode?: boolean;
}

interface Item {
  id: number;
  name: string;
  type?: string;
  category?: string | null;
  toothMode?: string;
  inChamber?: boolean;
  price?: number | string;
  /** From the list API: whose the item is, and whether this user may delete it */
  scope?: ItemScope;
  canEdit?: boolean;
  /** Dose, meal, duration and advice lists: "en" or "bn" */
  language?: string;
}

export function SettingsListPage({
  title,
  entity,
  hasType = false,
  typeOptions = [],
  hasToothMode = false,
}: SettingsListPageProps) {
  const [items, setItems] = useState<Item[]>([]);
  const [newName, setNewName] = useState("");
  const [newType, setNewType] = useState("");
  const [newToothMode, setNewToothMode] = useState<InvestigationToothMode>("none");
  // Lists with groups: the group of the item being added, and the group shown
  const grouped = GROUPED_LISTS.includes(entity);
  const [newGroup, setNewGroup] = useState("");
  const [loading, setLoading] = useState(true);
  const access = useListAccess(entity);
  // Lists kept in both languages. The super admin sees every item, each marked with its language,
  // and picks the language of a new one (or lets the text decide). Everyone in a clinic sees only
  // their prescription language (staff: their doctor's), and what they add goes into it.
  const languageList = LANGUAGE_LISTS.includes(entity);
  const byLanguage = languageList && !access.manageShared;
  const [language, setLanguage] = useState<RxLanguage>("en");
  const [newLanguage, setNewLanguage] = useState<"" | RxLanguage>("");
  // Super admin: show all, or one language to check it
  const [viewLanguage, setViewLanguage] = useState<"all" | RxLanguage>("all");
  useEffect(() => {
    if (!byLanguage) return;
    fetch("/api/account/rx-language")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d?.rxLanguage && setLanguage(d.rxLanguage))
      .catch(() => {});
  }, [byLanguage]);
  const shown = byLanguage
    ? items.filter((i) => (i.language ?? "en") === language)
    : languageList && viewLanguage !== "all"
      ? items.filter((i) => (i.language ?? "en") === viewLanguage)
      : items;
  const paged = usePagination(shown);

  const fetchItems = async () => {
    const res = await fetch(`/api/settings/${entity}`);
    const data = await res.json();
    // An error response (e.g. database not migrated yet) is an object, not a list
    setItems(Array.isArray(data) ? data : []);
    setLoading(false);
  };

  useEffect(() => {
    fetchItems();
  }, [entity]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;

    const body: any = { name: newName.trim() };
    if (hasType && newType) body.type = newType;
    if (hasToothMode) body.toothMode = newToothMode;
    if (grouped && newGroup.trim()) body.category = newGroup.trim();
    if (byLanguage) body.language = language;
    else if (languageList && newLanguage) body.language = newLanguage;

    const res = await fetch(`/api/settings/${entity}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      alert((await res.json().catch(() => null))?.error || "Could not add this item");
      return;
    }

    setNewName("");
    setNewType("");
    setNewToothMode("none");
    fetchItems();
  };

  const handleToothModeChange = async (id: number, toothMode: InvestigationToothMode) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, toothMode } : item)));
    const res = await fetch(`/api/settings/${entity}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, toothMode }),
    });
    if (!res.ok) fetchItems();
  };

  // Investigations: whether the chamber does the test itself, and what it charges
  const handleBillingChange = async (id: number, patch: { inChamber?: boolean; price?: number }) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
    const res = await fetch(`/api/settings/${entity}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    });
    if (!res.ok) fetchItems();
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Are you sure you want to delete this item?")) return;

    const res = await fetch(`/api/settings/${entity}?id=${id}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      alert((await res.json().catch(() => null))?.error || "Could not delete this item");
      return;
    }

    fetchItems();
  };

  return (
    <div className="space-y-6">
      {/* ─── Header ─── */}
      <motion.div
        initial="hidden"
        animate="show"
        variants={staggerContainer}
      >
        <motion.div variants={fadeInUp} className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <h1 className="page-title">
              {title}
            </h1>
            <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-1">
              {shown.length} {shown.length === 1 ? 'item' : 'items'} configured
            </p>
          </div>
          {languageList && !byLanguage && (
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5" role="tablist" aria-label="Show language">
              {([["all", "All"], ["en", "English"], ["bn", "বাংলা"]] as const).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={viewLanguage === value}
                  onClick={() => {
                    setViewLanguage(value);
                    // Adding while looking at one language puts the item in it
                    setNewLanguage(value === "all" ? "" : value);
                  }}
                  className={`px-3 py-1.5 text-xs rounded-md ${viewLanguage === value ? "bg-primary-600 text-white" : "text-slate-600 dark:text-slate-300"}`}
                >
                  {label} ({value === "all" ? items.length : items.filter((i) => (i.language ?? "en") === value).length})
                </button>
              ))}
            </div>
          )}
          {byLanguage && (
            <span className="badge bg-slate-100 text-slate-600 self-start sm:self-auto">
              {language === "bn" ? "বাংলা" : "English"} · your prescription language
            </span>
          )}
        </motion.div>
      </motion.div>

      {access.readOnlyNote && (
        <p className="text-[13px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-3">
          {access.readOnlyNote}
        </p>
      )}

      {/* ─── Add Form ─── */}
      {access.canAdd && (
      <motion.div
        initial="hidden"
        animate="show"
        variants={staggerContainer}
      >
        <motion.div variants={fadeInUp}>
          <form onSubmit={handleAdd} className="bento-card-premium p-4">
            <div className="flex flex-col md:flex-row gap-3">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="form-input flex-1 h-10"
                placeholder={`Enter ${title.toLowerCase()} name...`}
              />
              {hasType && (
                <select
                  value={newType}
                  onChange={(e) => setNewType(e.target.value)}
                  className="form-input w-auto h-10"
                >
                  <option value="">Type</option>
                  {typeOptions.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              )}
              {languageList && !byLanguage && (
                <select
                  value={newLanguage}
                  onChange={(e) => setNewLanguage(e.target.value as "" | RxLanguage)}
                  className="form-input w-auto h-10"
                  aria-label="Language"
                  title="Auto: Bangla if the text has Bangla letters or digits, else English"
                >
                  <option value="">Language: auto</option>
                  <option value="en">English</option>
                  <option value="bn">বাংলা</option>
                </select>
              )}
              {grouped && (
                <>
                  <input
                    type="text"
                    list={`groups-${entity}`}
                    value={newGroup}
                    onChange={(e) => setNewGroup(e.target.value)}
                    className="form-input h-10 md:w-48"
                    placeholder="Group (optional)"
                    aria-label="Group"
                  />
                  <datalist id={`groups-${entity}`}>
                    {Array.from(new Set(items.map((i) => i.category).filter(Boolean) as string[])).sort().map((g) => (
                      <option key={g} value={g} />
                    ))}
                  </datalist>
                </>
              )}
              {hasToothMode && (
                <select
                  value={newToothMode}
                  onChange={(e) => setNewToothMode(e.target.value as InvestigationToothMode)}
                  className="form-input w-auto h-10"
                  aria-label="Teeth on prescription"
                >
                  {INVESTIGATION_TOOTH_MODES.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              )}
              <motion.button
                type="submit"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                className="btn-primary text-xs h-10"
              >
                <Plus size={14} />
                Add
              </motion.button>
            </div>
          </form>
        </motion.div>
      </motion.div>
      )}

      {(grouped || byLanguage) && access.manageShared && (
        <div className="bento-card-premium p-4">
          <ImportNames entity={entity} onDone={fetchItems} withLanguage={byLanguage} />
        </div>
      )}

      {/* ─── Items List ─── */}
      <motion.div
        initial="hidden"
        animate="show"
        variants={staggerContainer}
      >
        <motion.div variants={fadeInUp} className="bento-card-premium overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-slate-500 dark:text-slate-400">Loading...</div>
          ) : shown.length === 0 ? (
            <div className="p-8 text-center">
              <motion.div
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 0.1, type: "spring", stiffness: 300, damping: 25 }}
                className="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800/50 flex items-center justify-center mx-auto mb-3"
              >
                <Settings size={22} className="text-slate-300 dark:text-slate-600" />
              </motion.div>
              <p className="text-[13px] text-slate-500 dark:text-slate-400">
                No items added yet
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800/40">
            {paged.items.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between px-4 py-3 hover:bg-slate-50"
              >
                <div>
                  <span className="text-sm text-slate-700">{item.name}</span>
                  {item.type && (
                    <span className="ml-2 badge bg-slate-100 text-slate-600">
                      {item.type}
                    </span>
                  )}
                  {item.category && (
                    <span className="ml-2 badge bg-slate-100 text-slate-600">
                      {item.category}
                    </span>
                  )}
                  {languageList && !byLanguage && (
                    <span className={`ml-2 badge ${item.language === "bn" ? "bg-amber-50 text-amber-700" : "bg-sky-50 text-sky-700"}`}>
                      {item.language === "bn" ? "বাংলা" : "English"}
                    </span>
                  )}
                  {scopeLabel(item.scope) && (
                    <span className="ml-2 badge bg-primary-50 text-primary-700">
                      {scopeLabel(item.scope)}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                {hasToothMode && access.canSetPrices && (
                  <label
                    className="flex items-center gap-1.5 text-xs text-slate-600 whitespace-nowrap cursor-pointer"
                    title="Turn on for tests the chamber does itself, such as a portable X-ray. Only these can be billed."
                  >
                    <input
                      type="checkbox"
                      checked={!!item.inChamber}
                      onChange={(e) => handleBillingChange(item.id, { inChamber: e.target.checked })}
                      className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                    />
                    In chamber
                  </label>
                )}
                {hasToothMode && access.canSetPrices && item.inChamber && (
                  <div className="flex items-center gap-1">
                    <span className="text-xs text-slate-400">৳</span>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      inputMode="decimal"
                      key={`${item.id}-${Number(item.price ?? 0)}`}
                      defaultValue={Number(item.price ?? 0) || ""}
                      onBlur={(e) => {
                        const price = Math.max(0, parseFloat(e.target.value) || 0);
                        if (price !== Number(item.price ?? 0)) handleBillingChange(item.id, { price });
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                      }}
                      placeholder="Price"
                      aria-label={`Price for ${item.name}${item.toothMode === "teeth" ? " per tooth" : ""}`}
                      title={item.toothMode === "teeth" ? "Price per tooth" : "Price"}
                      className="form-input w-24 h-8 py-0 text-xs"
                    />
                    {item.toothMode === "teeth" && <span className="text-[11px] text-slate-400 whitespace-nowrap">per tooth</span>}
                  </div>
                )}
                {hasToothMode && !access.manageShared && (
                  <span className="text-xs text-slate-500 whitespace-nowrap">
                    {INVESTIGATION_TOOTH_MODES.find((m) => m.value === (item.toothMode ?? "none"))?.label}
                  </span>
                )}
                {hasToothMode && access.manageShared && (
                  <select
                    value={item.toothMode ?? "none"}
                    onChange={(e) => handleToothModeChange(item.id, e.target.value as InvestigationToothMode)}
                    className="form-input w-auto h-8 py-0 text-xs"
                    aria-label={`Teeth on prescription for ${item.name}`}
                  >
                    {INVESTIGATION_TOOTH_MODES.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                )}
                {item.canEdit !== false && (
                <button
                  onClick={() => handleDelete(item.id)}
                  className="p-1.5 hover:bg-red-50 rounded text-red-500"
                  title="Delete"
                >
                  <Trash2 size={16} />
                </button>
                )}
                </div>
              </li>
            ))}
          </ul>
          )}
          {!loading && (
            <Pagination
              currentPage={paged.currentPage}
              totalItems={paged.totalItems}
              pageSize={paged.pageSize}
              onPageChange={paged.setPage}
            />
          )}
        </motion.div>
      </motion.div>
    </div>
  );
}
