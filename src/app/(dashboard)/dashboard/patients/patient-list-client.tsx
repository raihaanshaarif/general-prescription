"use client";

import { matchesIds, parseSearch } from "@/lib/search";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Search, UserPlus, Eye, Phone, Mail, Download, Users, Calendar, ChevronRight, Filter } from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";
import { InitialsAvatar } from "@/components/ui/medical-art";
import { exportToCSV } from "@/lib/export-csv";
import { Pagination } from "@/components/pagination";
import { motion, AnimatePresence, type Variants } from "motion/react";

interface Patient {
  id: number;
  patientNo: number;
  name: string;
  /** What the patient still owes across all bills */
  due?: number;
  phone: string;
  gender: string;
  email: string;
  appointmentCount: number;
  billingCount: number;
  createdAt: string;
}

// Spring configuration for physics-based animations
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

const cardHover: Variants = {
  rest: { scale: 1, y: 0, boxShadow: "0 2px 8px rgba(0, 0, 0, 0.04)" },
  hover: {
    scale: 1.02,
    y: -2,
    boxShadow: "0 8px 24px -4px rgba(0, 0, 0, 0.1)",
    transition: { ...springTransition, duration: 0.2 },
  },
};

export function PatientListClient({
  patients,
  totalCount,
  page,
  limit,
  query,
  filters,
}: {
  patients: Patient[];
  totalCount: number;
  page: number;
  limit: number;
  /** Search already applied by the server */
  query?: string;
  /** Filters already applied by the server */
  filters?: { gender: string; due: string; from: string; to: string };
}) {
  const [search, setSearch] = useState(query ?? "");
  const active = filters ?? { gender: "", due: "", from: "", to: "" };
  const activeCount = Object.values(active).filter(Boolean).length;
  const [showFilters, setShowFilters] = useState(activeCount > 0);
  const router = useRouter();

  // A filter changes the address, and the server sends back the matching patients
  const setFilter = (changes: Partial<typeof active>) => {
    const params = new URLSearchParams(window.location.search);
    for (const [key, value] of Object.entries(changes) as [string, string][]) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    params.delete("page");
    params.delete("find");
    router.replace(`?${params.toString()}`);
  };
  const searchRef = useRef<HTMLInputElement>(null);

  // "Find patient" (header search / ⌘K) lands here with ?find=1: focus the search box.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("find")) searchRef.current?.focus();
  }, []);

  // The list is paged, so the search runs on the server to reach every patient
  useEffect(() => {
    if (search.trim() === (query ?? "")) return;
    const t = setTimeout(() => {
      const params = new URLSearchParams(window.location.search);
      if (search.trim()) params.set("q", search.trim());
      else params.delete("q");
      params.delete("page");
      params.delete("find");
      router.replace(`?${params.toString()}`);
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  // Rows on screen narrow at once while the server search catches up
  const parsed = parseSearch(search);
  const term = search.trim().toLowerCase();
  const filtered = patients.filter(
    (p) =>
      !term ||
      (parsed.kind === "appointment" && search.trim() === (query ?? "")) ||
      p.name.toLowerCase().includes(term) ||
      p.phone.includes(term) ||
      p.email.toLowerCase().includes(term) ||
      matchesIds(parsed, { patientId: p.patientNo })
  );

  const onPageChange = (newPage: number) => {
    const params = new URLSearchParams(window.location.search);
    params.set("page", String(newPage));
    router.push(`?${params.toString()}`);
  };

  return (
    <div className="space-y-6">
      {/* ─── Header ─── */}
      <motion.section
        initial="hidden"
        animate="show"
        variants={staggerContainer}
      >
        <motion.div variants={fadeInUp} className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <h1 className="page-title">
              Patients
            </h1>
            <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-1">
              {totalCount} {activeCount > 0 || query ? "matching" : "registered"} patients
            </p>
          </div>
          <div className="flex items-center gap-2">
            <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}>
              <button
                onClick={() =>
                  exportToCSV(
                    filtered.map((p) => ({
                      id: `PIDN-${p.patientNo}`,
                      name: p.name,
                      phone: p.phone,
                      gender: p.gender,
                      email: p.email,
                      appointments: p.appointmentCount,
                      registered: p.createdAt,
                    })),
                    "patients",
                    [
                      { key: "id", label: "Patient ID" },
                      { key: "name", label: "Name" },
                      { key: "phone", label: "Phone" },
                      { key: "gender", label: "Gender" },
                      { key: "email", label: "Email" },
                      { key: "appointments", label: "Appointments" },
                      { key: "registered", label: "Registered" },
                    ]
                  )
                }
                className="btn-secondary text-xs h-9"
              >
                <Download size={14} />
                Export
              </button>
            </motion.div>
            <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}>
              <Link
                href="/dashboard/patients/add"
                className="btn-primary text-xs h-9"
              >
                <UserPlus size={14} />
                Add Patient
              </Link>
            </motion.div>
          </div>
        </motion.div>
      </motion.section>

      {/* ─── Search & Filters ─── */}
      <motion.section
        initial="hidden"
        animate="show"
        variants={staggerContainer}
      >
        <motion.div variants={fadeInUp} className="bento-card-premium p-4">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="flex h-9 w-full flex-none items-center gap-2 rounded-md border md:flex-1 border-slate-300 bg-white px-3 shadow-soft transition-[border-color,box-shadow] focus-within:border-primary-500 focus-within:ring-[3px] focus-within:ring-primary-500/15 dark:border-slate-700 dark:bg-slate-900">
              <Search size={16} aria-hidden className="text-slate-400 dark:text-slate-500" />
              <input
                ref={searchRef}
                type="search"
                aria-label="Search patients"
                placeholder="Search by name, patient ID (PIDN-12) or phone..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="flex-1 border-none bg-transparent text-[13px] text-slate-900 outline-none placeholder:text-slate-400 focus-visible:ring-0 focus-visible:ring-offset-0 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </div>
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => setShowFilters(!showFilters)}
              aria-expanded={showFilters}
              className={showFilters ? "btn-primary" : "btn-secondary"}
            >
              <Filter size={16} />
              Filters{activeCount > 0 ? ` (${activeCount})` : ""}
            </motion.button>
          </div>

          <AnimatePresence>
            {showFilters && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden"
              >
                <div className="pt-4 mt-4 border-t border-slate-100 dark:border-slate-800/50">
                  <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                    <label className="text-[12px] text-slate-600 dark:text-slate-300">
                      Gender
                      <select className="form-input mt-1" value={active.gender} onChange={(e) => setFilter({ gender: e.target.value })}>
                        <option value="">Any</option>
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                        <option value="Other">Other</option>
                      </select>
                    </label>
                    <label className="text-[12px] text-slate-600 dark:text-slate-300">
                      Dues
                      <select className="form-input mt-1" value={active.due} onChange={(e) => setFilter({ due: e.target.value })}>
                        <option value="">Any</option>
                        <option value="owing">Owes money</option>
                        <option value="clear">Nothing due</option>
                      </select>
                    </label>
                    <label className="text-[12px] text-slate-600 dark:text-slate-300">
                      Registered from
                      <input type="date" className="form-input mt-1" value={active.from} max={active.to || undefined} onChange={(e) => setFilter({ from: e.target.value })} />
                    </label>
                    <label className="text-[12px] text-slate-600 dark:text-slate-300">
                      Registered to
                      <input type="date" className="form-input mt-1" value={active.to} min={active.from || undefined} onChange={(e) => setFilter({ to: e.target.value })} />
                    </label>
                    <div className="flex items-end">
                      <button
                        type="button"
                        className="btn-secondary w-full"
                        disabled={activeCount === 0}
                        onClick={() => setFilter({ gender: "", due: "", from: "", to: "" })}
                      >
                        Clear filters
                      </button>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </motion.section>

      {/* ─── Patient Table ─── */}
      <motion.section
        initial="hidden"
        animate="show"
        variants={staggerContainer}
      >
        <motion.div variants={fadeInUp} className="bento-card-premium overflow-hidden">
          <div className="scroll-shadow-x">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800/60">
                  <th className="text-left text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-widest px-4 sm:px-6 py-3">
                    Patient ID
                  </th>
                  <th className="text-left text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-widest px-4 py-3">
                    Name
                  </th>
                  <th className="text-left text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-widest px-4 py-3">
                    Contact
                  </th>
                  <th className="hidden md:table-cell text-left text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-widest px-4 py-3">
                    Gender
                  </th>
                  <th className="hidden md:table-cell text-left text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-widest px-4 py-3">
                    Visits
                  </th>
                  <th className="hidden md:table-cell text-left text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-widest px-4 py-3">
                    Registered
                  </th>
                  <th className="text-left text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-widest px-4 py-3 pr-6">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/40">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-16">
                      <div className="flex flex-col items-center gap-2">
                        <motion.div
                          initial={{ scale: 0.8, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          transition={{ delay: 0.2, type: "spring", stiffness: 300, damping: 25 }}
                          className="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800/50 flex items-center justify-center"
                        >
                          <Users size={22} className="text-slate-300 dark:text-slate-600" />
                        </motion.div>
                        <p className="text-[13px] text-slate-500 dark:text-slate-400">
                          No patients found
                        </p>
                        <Link
                          href="/dashboard/patients/add"
                          className="text-[12px] font-medium text-primary-700 dark:text-primary-400 hover:underline"
                        >
                          Add your first patient
                        </Link>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filtered.map((patient, index) => (
                    <motion.tr
                      key={patient.id}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: index * 0.03, type: "spring", stiffness: 300, damping: 25 }}
                      className="hover:bg-slate-50/50 dark:hover:bg-slate-950 transition-colors duration-100 group"
                    >
                      <td className="px-4 sm:px-6 py-2.5">
                        <span className="whitespace-nowrap font-mono text-[12px] font-medium tabular-nums text-slate-600 dark:text-slate-400">
                          PIDN-{patient.patientNo}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <Link
                          href={`/dashboard/patients/${patient.id}`}
                          className="inline-flex items-center gap-2.5 text-[13.5px] font-medium text-slate-900 dark:text-slate-100 hover:text-primary-700 dark:hover:text-primary-400 transition-colors"
                        >
                          <InitialsAvatar name={patient.name} />
                          {patient.name}
                        </Link>
                        {!!patient.due && (
                          <span className="badge badge-danger ml-2 whitespace-nowrap" title="Total unpaid amount of this patient">
                            Due {formatCurrency(patient.due)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex flex-col gap-1">
                          {patient.phone && (
                            <a
                              href={`tel:${patient.phone}`}
                              className="flex items-center gap-1.5 text-[12px] text-slate-500 dark:text-slate-400 hover:text-primary-700 dark:hover:text-primary-400 transition-colors"
                            >
                              <Phone size={12} />
                              {patient.phone}
                            </a>
                          )}
                          {patient.email && (
                            <a
                              href={`mailto:${patient.email}`}
                              className="flex items-center gap-1.5 text-[12px] text-slate-500 dark:text-slate-400 hover:text-primary-700 dark:hover:text-primary-400 transition-colors"
                            >
                              <Mail size={12} />
                              <span className="truncate max-w-[150px]">{patient.email}</span>
                            </a>
                          )}
                        </div>
                      </td>
                      <td className="hidden md:table-cell px-4 py-2.5">
                        <span className="text-[12px] text-slate-500 dark:text-slate-400">
                          {patient.gender || "-"}
                        </span>
                      </td>
                      <td className="hidden md:table-cell px-4 py-2.5">
                        <motion.div
                          whileHover={{ scale: 1.05 }}
                          className="inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400"
                        >
                          <Calendar size={12} className="mr-1.5" />
                          {patient.appointmentCount}
                        </motion.div>
                      </td>
                      <td className="hidden md:table-cell px-4 py-2.5">
                        <span className="text-[12px] text-slate-500 dark:text-slate-400">
                          {formatDate(patient.createdAt)}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 pr-6">
                        <div className="flex items-center gap-1">
                          <motion.div whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }}>
                            <Link
                              href={`/dashboard/patients/${patient.id}`}
                              className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/50 transition-colors"
                              title="View Profile"
                            >
                              <Eye size={16} className="text-slate-500 dark:text-slate-400" />
                            </Link>
                          </motion.div>
                          <motion.div
                            whileHover={{ scale: 1.1, x: 2 }}
                            whileTap={{ scale: 0.9 }}
                          >
                            <Link
                              href={`/dashboard/patients/${patient.id}`}
                              className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/50 transition-colors opacity-0 group-hover:opacity-100"
                              title="View Profile"
                            >
                              <ChevronRight size={16} className="text-slate-500 dark:text-slate-400" />
                            </Link>
                          </motion.div>
                        </div>
                      </td>
                    </motion.tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800/60">
            <Pagination
              currentPage={page}
              totalItems={totalCount}
              pageSize={limit}
              onPageChange={onPageChange}
            />
          </div>
        </motion.div>
      </motion.section>
    </div>
  );
}
