"use client";

import { visitTypeBadge, visitTypeLabel } from "@/lib/visit-type";
import { useEffect, useState } from "react";
import { matchesIds, parseSearch } from "@/lib/search";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Search, CalendarPlus, Eye, Phone, Calendar, ChevronRight, Filter, Clock, CheckCircle, XCircle, PlayCircle } from "lucide-react";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import { Pagination, PagedBody } from "@/components/pagination";
import { motion, AnimatePresence, type Variants } from "motion/react";

interface Appointment {
  id: number;
  appointmentNo: number;
  patientName: string;
  patientId: number;
  patientNo: number;
  patientPhone: string;
  doctorName: string;
  datetime: string;
  status: string;
  visitType?: string;
  serial?: number | null;
  /** What the patient still owes across all bills */
  patientDue?: number;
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

const statusConfig: Record<string, { icon: React.ReactNode; className: string; label: string }> = {
  Pending: {
    icon: <Clock size={12} />,
    className: "bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-500/20 dark:bg-amber-950/30 dark:text-amber-400 dark:ring-amber-500/20",
    label: "Pending",
  },
  Confirmed: {
    icon: <CheckCircle size={12} />,
    className: "bg-primary-50 text-primary-700 ring-1 ring-inset ring-primary-500/20 dark:bg-primary-950/30 dark:text-primary-400 dark:ring-primary-500/20",
    label: "Confirmed",
  },
  InProgress: {
    icon: <PlayCircle size={12} />,
    className: "bg-accent-50 text-accent-700 ring-1 ring-inset ring-accent-500/20 dark:bg-accent-500/10 dark:text-accent-300 dark:ring-accent-500/20",
    label: "In Progress",
  },
  Completed: {
    icon: <CheckCircle size={12} />,
    className: "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-500/20 dark:bg-emerald-950/30 dark:text-emerald-400 dark:ring-emerald-500/20",
    label: "Completed",
  },
  Cancelled: {
    icon: <XCircle size={12} />,
    className: "bg-red-50 text-red-700 ring-1 ring-inset ring-red-500/20 dark:bg-red-950/30 dark:text-red-400 dark:ring-red-500/20",
    label: "Cancelled",
  },
};

export function AppointmentListClient({
  appointments,
  totalCount,
  page,
  limit,
  query,
}: {
  appointments: Appointment[];
  totalCount?: number;
  page?: number;
  limit?: number;
  /** Search already applied by the server (All Appointments). Without it the list is filtered here only. */
  query?: string;
}) {
  const router = useRouter();
  const [search, setSearch] = useState(query ?? "");
  const serverSearch = query !== undefined;

  // All Appointments is paged, so the search has to run on the server to reach every page
  useEffect(() => {
    if (!serverSearch || search.trim() === (query ?? "")) return;
    const t = setTimeout(() => {
      const params = new URLSearchParams(window.location.search);
      if (search.trim()) params.set("q", search.trim());
      else params.delete("q");
      params.delete("page");
      router.replace(`?${params.toString()}`);
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const [statusFilter, setStatusFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const parsed = parseSearch(search);
  const filtered = appointments.filter((a) => {
    const term = search.trim().toLowerCase();
    const matchesSearch =
      !term ||
      a.patientName.toLowerCase().includes(term) ||
      a.doctorName.toLowerCase().includes(term) ||
      a.patientPhone.includes(term) ||
      matchesIds(parsed, { patientId: a.patientNo, appointmentId: a.appointmentNo });
    const matchesStatus = !statusFilter || a.status === statusFilter;
    const aptDate = new Date(a.datetime);
    const matchesDateFrom = !dateFrom || aptDate >= new Date(dateFrom);
    const matchesDateTo = !dateTo || aptDate <= new Date(dateTo + "T23:59:59");
    return matchesSearch && matchesStatus && matchesDateFrom && matchesDateTo;
  });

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
              Appointments
            </h1>
            <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-1">
              {totalCount || appointments.length} total appointments
            </p>
          </div>
          <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}>
            <Link
              href="/dashboard/appointments/add"
              className="btn-primary text-xs h-9"
            >
              <CalendarPlus size={14} />
              Add Appointment
            </Link>
          </motion.div>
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
            <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-950 rounded-lg px-3 py-2.5 flex-1">
              <Search size={18} className="text-slate-400 dark:text-slate-500" />
              <input
                type="text"
                placeholder="Search by patient name, patient ID (PIDN-12), phone, doctor or APPN..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="bg-transparent border-none outline-none flex-1 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
            </div>
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="form-input min-w-0 flex-1 sm:flex-none sm:w-auto text-sm h-10"
                title="From date"
              />
              <span className="text-slate-400 dark:text-slate-500">to</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="form-input min-w-0 flex-1 sm:flex-none sm:w-auto text-sm h-10"
                title="To date"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="form-input w-auto h-10"
            >
              <option value="">All Status</option>
              <option value="Pending">Pending</option>
              <option value="Confirmed">Confirmed</option>
              <option value="InProgress">In Progress</option>
              <option value="Completed">Completed</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>
        </motion.div>
      </motion.section>

      {/* ─── Appointments Table ─── */}
      <motion.section
        initial="hidden"
        animate="show"
        variants={staggerContainer}
      >
        <motion.div variants={fadeInUp} className="bento-card-premium overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800/60">
                  <th className="text-left text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-widest px-6 py-3 first:pl-6">
                    ID
                  </th>
                  <th className="text-left text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-widest px-4 py-3">
                    Doctor
                  </th>
                  <th className="text-left text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-widest px-4 py-3">
                    Patient
                  </th>
                  <th className="text-left text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-widest px-4 py-3">
                    Phone
                  </th>
                  <th className="text-left text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-widest px-4 py-3">
                    Date & Time
                  </th>
                  <th className="text-left text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-widest px-4 py-3">
                    Status
                  </th>
                  <th className="text-left text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-widest px-4 py-3 pr-6">
                    Actions
                  </th>
                </tr>
              </thead>
              <PagedBody
                pageSize={totalCount !== undefined ? Math.max(limit ?? 0, appointments.length, 1) : undefined}
                className="divide-y divide-slate-100 dark:divide-slate-800/40"
              >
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
                          <Calendar size={22} className="text-slate-300 dark:text-slate-600" />
                        </motion.div>
                        <p className="text-[13px] text-slate-500 dark:text-slate-400">
                          No appointments found
                        </p>
                        <Link
                          href="/dashboard/appointments/add"
                          className="text-[12px] font-medium text-primary-700 dark:text-primary-400 hover:underline"
                        >
                          Schedule your first appointment
                        </Link>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filtered.map((apt, index) => {
                    const status = statusConfig[apt.status] || statusConfig.Pending;
                    return (
                      <motion.tr
                        key={apt.id}
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: index * 0.03, type: "spring", stiffness: 300, damping: 25 }}
                        className="hover:bg-slate-50/50 dark:hover:bg-slate-950 transition-colors duration-100 group"
                      >
                        <td className="px-6 py-4 first:pl-6">
                          <span className="text-[12px] font-semibold text-primary-700 dark:text-primary-400">
                            APPN-{apt.appointmentNo}
                          </span>
                        </td>
                        <td className="px-4 py-4">
                          <span className="text-[14px] font-medium text-slate-900 dark:text-slate-100">
                            {apt.doctorName}
                          </span>
                        </td>
                        <td className="px-4 py-4">
                          <Link
                            href={`/dashboard/patients/${apt.patientId}`}
                            className="text-[14px] font-medium text-slate-900 dark:text-slate-100 hover:text-primary-700 dark:hover:text-primary-400 transition-colors"
                          >
                            {apt.patientName}
                          </Link>
                          <span className="ml-1.5 whitespace-nowrap font-mono text-[11px] font-normal text-slate-500 dark:text-slate-400">PIDN-{apt.patientNo}</span>
                          {apt.serial != null && (
                            <span className="badge badge-neutral ml-2 whitespace-nowrap font-mono" title="Serial number for this doctor on this day">SL {apt.serial}</span>
                          )}
                          {apt.visitType && (
                            <span className={`${visitTypeBadge(apt.visitType)} ml-2`}>{visitTypeLabel(apt.visitType)}</span>
                          )}
                          {!!apt.patientDue && (
                            <span className="badge badge-danger ml-2 whitespace-nowrap" title="Total unpaid amount of this patient">
                              Due {formatCurrency(apt.patientDue)}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-4">
                          <a
                            href={`tel:${apt.patientPhone}`}
                            className="flex items-center gap-1.5 text-[12px] text-slate-500 dark:text-slate-400 hover:text-primary-700 dark:hover:text-primary-400 transition-colors"
                          >
                            <Phone size={12} />
                            {apt.patientPhone}
                          </a>
                        </td>
                        <td className="px-4 py-4">
                          <span className="text-[12px] text-slate-500 dark:text-slate-400">
                            {formatDateTime(apt.datetime)}
                          </span>
                        </td>
                        <td className="px-4 py-4">
                          <motion.span
                            whileHover={{ scale: 1.05 }}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold ${status.className}`}
                          >
                            {status.icon}
                            {status.label}
                          </motion.span>
                        </td>
                        <td className="px-4 py-4 pr-6">
                          <div className="flex items-center gap-1">
                            <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                              <Link
                                href={`/dashboard/appointments/${apt.id}`}
                                className="inline-flex items-center justify-center rounded-md border border-primary-700/15 bg-primary-700 px-3 py-1.5 text-[12px] font-semibold text-white shadow-sm transition-colors hover:bg-primary-800 dark:border-primary-400/20 dark:bg-slate-800 dark:hover:bg-slate-900"
                                title="Start prescription"
                              >
                                Start
                              </Link>
                            </motion.div>
                            <motion.div
                              whileHover={{ scale: 1.1, x: 2 }}
                              whileTap={{ scale: 0.9 }}
                            >
                              <Link
                                href={`/dashboard/appointments/${apt.id}`}
                                className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/50 transition-colors opacity-0 group-hover:opacity-100"
                                title="View Details"
                              >
                                <ChevronRight size={16} className="text-slate-500 dark:text-slate-400" />
                              </Link>
                            </motion.div>
                          </div>
                        </td>
                      </motion.tr>
                    );
                  })
                )}
              </PagedBody>
            </table>
          </div>
          {totalCount !== undefined && page !== undefined && limit !== undefined && (
            <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800/60">
              <Pagination
                currentPage={page}
                totalItems={totalCount}
                pageSize={limit}
                onPageChange={onPageChange}
              />
            </div>
          )}
        </motion.div>
      </motion.section>
    </div>
  );
}
