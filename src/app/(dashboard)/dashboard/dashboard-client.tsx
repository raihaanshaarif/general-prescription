"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AmountsHidden, taka, useAmountsHidden } from "@/components/dashboard/amounts";
import { hideAmountsCookie } from "@/lib/hide-amounts";
import Link from "next/link";
import { BranchesPanel } from "@/components/dashboard/branches-panel";
import type { BranchComparison } from "@/lib/branch-comparison";
import { visitTypeBadge, visitTypeLabel } from "@/lib/visit-type";
import { formatCurrency } from "@/lib/utils";
import { featureOfPath } from "@/lib/license-stage";
import {
  Eye,
  EyeOff,
  AlertTriangle,
  BellRing,
  Calendar,
  CalendarCheck,
  ChevronRight,
  FileText,
  Package,
  Phone,
  Plus,
  Stethoscope,
  UserPlus,
  Wallet,
} from "lucide-react";

type QueueRow = {
  id: number;
  patientId: number;
  patientNo: number;
  patientName: string;
  patientPhone: string;
  doctorName: string;
  datetime: string;
  status: string;
  isNew: boolean;
  visitType: string;
  serial: number | null;
  doctorId: number;
  /** The billed treatment, else the first chief complaint */
  procedure: string;
};

export interface DashboardData {
  today: {
    total: number;
    waiting: number;
    inProgress: number;
    completed: number;
    cancelled: number;
    newPatients: number;
    returningPatients: number;
  };
  queue: QueueRow[];
  /** Details of the patient in the chair, or next up */
  focus: {
    gender: string;
    age: number | null;
    alerts: string[];
    bp: string;
    /** What they owe across open bills: managers only */
    plan: { total: number; paid: number; due: number; adjusted: number } | null;
  } | null;
  nextPatient: QueueRow | null;
  inChair: QueueRow | null;
  pendingConfirmations: number;
  upcoming: { id: number; patientId: number; patientNo: number; patientName: string; datetime: string; status: string }[];
  upcomingTotal: number;
  followUps: {
    appointmentId: number;
    patientId: number;
    patientName: string;
    patientPhone: string;
    dueDate: string;
    overdue: boolean;
  }[];
  followUpsTotal: number;
  followUpsOverdue: number;
  patients: { total: number; newThisMonth: number; newLastMonthToDate: number };
  /** Only sent to roles that may see clinic income (admin, doctor). */
  finance: {
    collectedToday: number;
    collectedYesterday: number;
    collectedThisMonth: number;
    collectedLastMonthToDate: number;
    billedThisMonth: number;
    billsThisMonth: number;
    paidOnMonthBills: number;
    methods: { cash: number; card: number; mobile: number };
    trend: { date: string; amount: number }[];
    monthTrend: { date: string; amount: number }[];
    /** One total per month, the last 12 months */
    yearTrend: { date: string; amount: number }[];
    patientsOwing: number;
    outstanding: number;
    totalBilled: number;
    totalPaid: number;
    topDues: {
      patientId: number;
      patientName: string;
      patientPhone: string;
      due: number;
      bills: number;
      since: string | null;
    }[];
    procedures: { name: string; count: number; amount: number }[];
    lowStock: { id: number; name: string; quantity: number; unit: string | null }[];
    lowStockTotal: number;
  } | null;
}

/** Status pills, as on the design: done, in the chair, waiting, booked */
const STATUS_PILL: Record<string, string> = {
  Pending: "bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300",
  Confirmed: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  InProgress: "bg-primary-600 text-white",
  Completed: "bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300",
  Cancelled: "bg-red-50 text-red-700 line-through dark:bg-red-500/10 dark:text-red-300",
};
const STATUS_LABEL: Record<string, string> = { InProgress: "With the doctor" };
/** Initials tiles stay neutral: red and amber are kept for status */
const AVATAR = "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300";

function greeting(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

const formatTime = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
const formatShortDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

/** Percent change, or null when there is nothing to compare against. */
function change(current: number, previous: number) {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

function daysAgo(iso: string) {
  const ms = Date.now() - new Date(iso).getTime();
  return Math.max(0, Math.floor(ms / 86_400_000));
}

export function DashboardClient({
  data,
  branches,
  firstName = "",
  features = null,
  userId = "",
  amountsHidden = false,
  canWrite = true,
}: {
  data: DashboardData;
  branches: BranchComparison | null;
  firstName?: string;
  /** The clinic package's features; null means all. Links to pages outside it are left out. */
  features?: string[] | null;
  userId?: string;
  /** The user's saved choice to blur money figures */
  amountsHidden?: boolean;
  /** Doctors and admins write prescriptions; staff open the visit instead */
  canWrite?: boolean;
}) {
  const router = useRouter();
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  useEffect(() => setUpdatedAt(new Date()), [data]);
  // The queue changes as the front desk works: reload it every minute while the tab is in view, and on return
  useEffect(() => {
    const refresh = () => document.visibilityState === "visible" && router.refresh();
    const timer = setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router]);
  const [hideAmounts, setHideAmounts] = useState(amountsHidden);
  const toggleAmounts = () => {
    const next = !hideAmounts;
    setHideAmounts(next);
    // Remembered for a year, so it stays hidden until this user shows it again
    document.cookie = `${hideAmountsCookie(userId)}=${next ? "1" : "0"}; path=/; max-age=31536000; samesite=lax`;
  };
  const open = (href: string) => {
    const feature = featureOfPath(href);
    return !features || !feature || features.includes(feature);
  };
  /** The link if the package has that page, else a billing page everyone has */
  const orBilling = (href: string, fallback = "/dashboard/billing/due-collection") => (open(href) ? href : fallback);
  const linkIf = (href: string) => (open(href) ? href : undefined);
  const today = new Date();
  const formattedDate = today.toLocaleDateString("en-GB", { weekday: "long", year: "numeric", month: "long", day: "numeric" });

  const { finance } = data;
  const expectedToday = data.today.total - data.today.cancelled;
  const seenPct = expectedToday > 0 ? Math.round((data.today.completed / expectedToday) * 100) : 0;

  const subtitle =
    expectedToday === 0
      ? "No patients are booked for today."
      : `${expectedToday} patient${expectedToday === 1 ? "" : "s"} booked today — ${data.today.completed} seen, ${data.today.waiting} waiting${
          data.today.inProgress ? `, ${data.today.inProgress} with the doctor` : ""
        }.`;
  const vsYesterday = finance ? change(finance.collectedToday, finance.collectedYesterday) : null;

  return (
    <AmountsHidden.Provider value={hideAmounts}>
    <div className="space-y-4 stagger-fade-up">
      {/* ─── Hero ─── */}
      <section aria-label="Today" className="hero-banner !px-4 !py-3.5">
        <div className="relative flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            <h1 className="font-display text-[18px] font-extrabold leading-tight tracking-tight text-slate-900 dark:text-slate-50" suppressHydrationWarning>
              {greeting(today.getHours())}
              {firstName ? `, ${firstName}` : ""}
            </h1>
            <p className="text-[12.5px] text-slate-500 dark:text-slate-400" suppressHydrationWarning>
              <span className="font-semibold text-slate-700 dark:text-slate-200">{formattedDate}</span> · {subtitle}
              {updatedAt && <span> Updated {formatTime(updatedAt.toISOString())}.</span>}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(finance || branches) && (
              <button
                type="button"
                onClick={toggleAmounts}
                aria-pressed={hideAmounts}
                aria-label={hideAmounts ? "Show amounts" : "Hide amounts"}
                title={hideAmounts ? "Amounts are hidden. Click to show them." : "Hide amounts: blur the money figures on this page"}
                className="btn-secondary !h-10 !w-10 sm:!h-8 sm:!w-8 !rounded-lg !px-0"
              >
                {/* Icon only, so the banner's buttons stay on one row */}
                {hideAmounts ? <EyeOff size={15} aria-hidden /> : <Eye size={15} aria-hidden />}
              </button>
            )}
            {finance && (
              <Link href="/dashboard/billing/due-collection" className="btn-secondary !h-10 sm:!h-8 !rounded-lg !px-3 !text-[12.5px]">
                <Wallet size={14} aria-hidden />
                Collect payment
              </Link>
            )}
            <Link href="/dashboard/appointments/add" className="btn-secondary !h-10 sm:!h-8 !rounded-lg !px-3 !text-[12.5px]">
              <Plus size={14} aria-hidden />
              New appointment
            </Link>
            <Link href="/dashboard/patients/add" className="btn-primary !h-10 sm:!h-8 !rounded-lg !px-3 !text-[12.5px]">
              <UserPlus size={14} aria-hidden />
              New patient
            </Link>
          </div>
        </div>

        <div className="relative mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
          <HeroStat
            href="/dashboard/appointments/today"
            label="Patients today"
            value={String(expectedToday)}
            note={expectedToday > 0 ? `${data.today.returningPatients} returning · ${data.today.newPatients} new` : "Nothing booked"}
          />
          {finance ? (
            <HeroStat
              href={orBilling("/dashboard/finance/income")}
              label="Collected today"
              value={taka(finance.collectedToday)}
              note={
                vsYesterday === null
                  ? <>Yesterday {taka(finance.collectedYesterday)}</>
                  : `${vsYesterday >= 0 ? "▲" : "▼"} ${Math.abs(vsYesterday)}% vs yesterday`
              }
            />
          ) : (
            <HeroStat
              href="/dashboard/appointments"
              label="Awaiting confirmation"
              value={String(data.pendingConfirmations)}
              note="From today onward"
            />
          )}
          {finance && (
            <HeroStat
              href={orBilling("/dashboard/reports/patient-due")}
              label="Outstanding dues"
              value={taka(finance.outstanding)}
              note={finance.patientsOwing === 0 ? (finance.totalBilled > 0 ? "All settled" : "No bills yet") : `${finance.patientsOwing} patient${finance.patientsOwing === 1 ? "" : "s"} owe`}
            />
          )}
          <HeroStat
            href="/dashboard/appointments/next-visit"
            label="Follow-ups to call"
            value={String(data.followUpsTotal)}
            note={
              data.followUpsTotal === 0
                ? "All recalls booked"
                : data.followUpsOverdue > 0
                  ? `${data.followUpsOverdue} overdue`
                  : "Due this week"
            }
          />
        </div>
      </section>

      {/* ─── Queue and the patient in the chair ─── */}
      <div className="flex flex-wrap items-stretch gap-4">
        <section aria-labelledby="queue-heading" className="card flex min-w-0 flex-[2_1_600px] flex-col overflow-hidden p-0">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 pb-2.5 pt-3.5">
            <div>
              <h2 id="queue-heading" className="card-title">
                Today&apos;s queue
              </h2>
              <p className="card-subtitle">
                {expectedToday > 0 ? `${data.today.newPatients} new, ${data.today.returningPatients} returning` : "Appointments booked for today"}
              </p>
            </div>
            {expectedToday > 0 && (
              <div className="flex max-w-[340px] flex-[1_1_220px] items-center gap-3.5">
                <div
                  className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
                  role="progressbar"
                  aria-valuenow={seenPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Patients seen today"
                >
                  <div className="h-full rounded-full bg-primary-600" style={{ width: `${seenPct}%` }} />
                </div>
                <span className="whitespace-nowrap text-[13px] font-semibold text-primary-700 dark:text-primary-300">
                  {data.today.completed} of {expectedToday} seen
                </span>
              </div>
            )}
            <Link href="/dashboard/appointments/today" className="inline-flex min-h-[44px] items-center text-[13px] font-semibold sm:min-h-0 text-primary-700 hover:text-primary-900 dark:text-primary-300">
              Open today&apos;s list
            </Link>
          </div>

          {data.queue.length === 0 ? (
            <EmptyPanel
              icon={<CalendarCheck size={20} />}
              title="No appointments today"
              body="Walk-in patients can be booked straight away."
              action={{ href: "/dashboard/appointments/add", label: "New appointment" }}
            />
          ) : (
            <div className="max-h-[400px] overflow-auto">
              <ul className="min-w-[640px]">
                {data.queue.map((apt) => {
                  const isNext = data.nextPatient?.id === apt.id;
                  const inChair = apt.status === "InProgress";
                  return (
                    <li
                      key={apt.id}
                      className={`flex items-center gap-3 border-t border-slate-100 px-4 py-2 dark:border-slate-800 ${
                        inChair ? "bg-primary-50/70 dark:bg-primary-500/10" : ""
                      }`}
                    >
                      <span className="w-[62px] flex-none text-[12.5px] font-semibold text-slate-600 tabular dark:text-slate-400" suppressHydrationWarning>
                        {formatTime(apt.datetime)}
                      </span>
                      <span className={`flex h-8 w-8 flex-none items-center justify-center rounded-[10px] font-display text-[12px] font-bold ${AVATAR}`}>
                        {initials(apt.patientName)}
                      </span>
                      <div className="min-w-0 flex-[1.3]">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Link
                            href={`/dashboard/appointments/${apt.id}`}
                            className={`truncate text-[13.5px] font-semibold hover:text-primary-700 hover:underline dark:hover:text-primary-300 ${
                              apt.status === "Cancelled" ? "text-slate-400 line-through" : "text-slate-900 dark:text-slate-100"
                            }`}
                          >
                            {apt.patientName}
                          </Link>
                          {apt.serial != null && (
                            <span className="badge badge-neutral whitespace-nowrap font-mono" title="Serial number for this doctor today">
                              SL {apt.serial}
                            </span>
                          )}
                          {isNext && <span className="badge badge-neutral">Next</span>}
                        </div>
                        <p className="mt-0.5 flex items-center gap-1.5 overflow-hidden whitespace-nowrap text-[12px] text-slate-500 dark:text-slate-400">
                          <span className="font-mono">PIDN-{apt.patientNo}</span>
                          <span aria-hidden>·</span>
                          <span className={visitTypeBadge(apt.visitType)}>{visitTypeLabel(apt.visitType)}</span>
                          <span aria-hidden>·</span>
                          <span className="truncate">{apt.doctorName}</span>
                        </p>
                      </div>
                      <div className="flex min-w-0 flex-[1.4] items-center gap-2">
                        <span className="truncate text-[13px] text-slate-600 dark:text-slate-300">{apt.procedure || "—"}</span>
                      </div>
                      {apt.patientPhone ? (
                        <a
                          href={`tel:${apt.patientPhone}`}
                          aria-label={`Call ${apt.patientName}`}
                          className="btn-ghost btn-icon flex-none lg:hidden"
                        >
                          <Phone size={15} aria-hidden />
                        </a>
                      ) : null}
                      {apt.patientPhone ? (
                        <a
                          href={`tel:${apt.patientPhone}`}
                          className="hidden flex-none items-center gap-1.5 text-[12px] text-slate-500 hover:text-primary-700 lg:inline-flex dark:text-slate-400"
                        >
                          <Phone size={12} aria-hidden />
                          {apt.patientPhone}
                        </a>
                      ) : null}
                      <span className="w-[96px] flex-none text-right">
                        <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-semibold ${STATUS_PILL[apt.status] ?? STATUS_PILL.Confirmed}`}>
                          {STATUS_LABEL[apt.status] ?? apt.status}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ul>
              {data.today.total > data.queue.length && (
                <Link href="/dashboard/appointments/today" className="link block border-t border-slate-100 px-4 py-2.5 text-[12.5px] dark:border-slate-800">
                  {data.today.total - data.queue.length} more today · Open today&apos;s list
                </Link>
              )}
            </div>
          )}
        </section>

        <FocusCard data={data} canWrite={canWrite} />
      </div>

      {/* ─── Lists ─── */}
      <section className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,300px),1fr))] items-start gap-4">
        <div className="card flex flex-col overflow-hidden p-0">
          <PanelHeader title="Follow-ups due" subtitle="Recalls without a booked visit" href="/dashboard/appointments/next-visit" linkLabel="View all" />
          {data.followUps.length === 0 ? (
            <EmptyPanel icon={<BellRing size={20} />} title="No calls to make" body="No recall from the last 30 days is waiting for a booking." />
          ) : (
            <ul className="flex-1">
              {data.followUps.map((f) => (
                <li key={f.appointmentId} className="flex items-center gap-3.5 border-t border-slate-100 px-4 py-2 dark:border-slate-800">
                  <span
                    className={`flex h-8 w-8 flex-none items-center justify-center rounded-[10px] font-display text-[12px] font-bold ${
                      f.overdue ? "bg-red-50 text-red-800" : AVATAR
                    }`}
                  >
                    {initials(f.patientName)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/dashboard/patients/${f.patientId}`}
                      className="block truncate text-[13.5px] font-semibold text-slate-900 hover:text-primary-700 hover:underline dark:text-slate-100 dark:hover:text-primary-300"
                    >
                      {f.patientName}
                    </Link>
                    <p className={`mt-0.5 text-[12px] ${f.overdue ? "text-red-700 dark:text-red-300" : "text-slate-500 dark:text-slate-400"}`} suppressHydrationWarning>
                      {f.overdue ? `Overdue · was due ${formatShortDate(f.dueDate)}` : `Due ${formatShortDate(f.dueDate)}`}
                    </p>
                  </div>
                  {f.patientPhone && (
                    <a
                      href={`tel:${f.patientPhone}`}
                      className="flex h-8 w-8 flex-none items-center justify-center rounded-[10px] border border-primary-100 bg-primary-50 text-primary-700 transition-colors hover:bg-primary-100 dark:border-primary-500/20 dark:bg-primary-500/10 dark:text-primary-300"
                      aria-label={`Call ${f.patientName}`}
                      title={f.patientPhone}
                    >
                      <Phone size={16} />
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}
          {data.followUpsTotal > data.followUps.length && (
            <div className="border-t border-slate-100 px-4 py-2 text-[12px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
              {data.followUpsTotal - data.followUps.length} more on the next visit list
            </div>
          )}
        </div>

        <div className="card flex flex-col overflow-hidden p-0">
          <PanelHeader title="Coming up" subtitle={`${data.upcomingTotal} booked in the next 7 days`} href="/dashboard/appointments/calendar" linkLabel="Calendar" />
          {data.upcoming.length === 0 ? (
            <EmptyPanel icon={<Calendar size={20} />} title="Nothing booked" body="No visits in the next 7 days." />
          ) : (
            <ul className="flex-1">
              {data.upcoming.map((apt) => {
                const d = new Date(apt.datetime);
                return (
                  <li key={apt.id}>
                    <Link
                      href={`/dashboard/appointments/${apt.id}`}
                      className="group flex items-center gap-3.5 border-t border-slate-100 px-4 py-2 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40"
                    >
                      <div
                        className="flex h-9 w-9 flex-none flex-col items-center justify-center rounded-lg border border-slate-200 bg-slate-50 leading-none dark:border-slate-700 dark:bg-slate-800"
                        suppressHydrationWarning
                      >
                        <span className="text-[11px] font-bold uppercase text-primary-700 dark:text-primary-300">{d.toLocaleDateString("en-GB", { weekday: "short" })}</span>
                        <span className="mt-0.5 font-display text-[15px] font-bold text-slate-900 dark:text-slate-100">{d.getDate()}</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13.5px] font-semibold text-slate-900 group-hover:text-primary-700 dark:text-slate-100 dark:group-hover:text-primary-300">
                          {apt.patientName}
                          <span className="ml-1.5 whitespace-nowrap font-mono text-[11px] font-normal text-slate-500 dark:text-slate-400">PIDN-{apt.patientNo}</span>
                        </p>
                        <p className="mt-0.5 text-[12px] text-slate-500 dark:text-slate-400" suppressHydrationWarning>
                          {formatTime(apt.datetime)}
                        </p>
                      </div>
                      <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-semibold ${STATUS_PILL[apt.status] ?? STATUS_PILL.Confirmed}`}>
                        {STATUS_LABEL[apt.status] ?? apt.status}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {finance && (
          <div className="card flex flex-col overflow-hidden p-0">
            <PanelHeader
              title="Highest dues"
              subtitle={<>{taka(finance.outstanding)} outstanding in total</>}
              href={linkIf("/dashboard/reports/patient-due")}
              linkLabel="Due report"
            />
            {finance.topDues.length === 0 ? (
              <EmptyPanel icon={<Wallet size={20} />} title="No dues" body={finance.totalBilled > 0 ? "Every bill is paid in full." : "No bills yet."} />
            ) : (
              <ul className="flex-1">
                {finance.topDues.map((d) => (
                  <li key={d.patientId}>
                    <Link
                      href={`/dashboard/patients/${d.patientId}/ledger`}
                      className="group flex items-center gap-3.5 border-t border-slate-100 px-4 py-2 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40"
                    >
                      <span className={`flex h-8 w-8 flex-none items-center justify-center rounded-[10px] font-display text-[12px] font-bold ${AVATAR}`}>
                        {initials(d.patientName)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13.5px] font-semibold text-slate-900 group-hover:text-primary-700 dark:text-slate-100 dark:group-hover:text-primary-300">
                          {d.patientName}
                        </p>
                        <p className="mt-0.5 truncate text-[12px] text-slate-500 dark:text-slate-400" suppressHydrationWarning>
                          {d.bills} open bill{d.bills === 1 ? "" : "s"}
                          {d.since ? `, oldest ${daysAgo(d.since)} days` : ""}
                        </p>
                      </div>
                      <span className="tabular text-[14px] font-bold text-red-700 dark:text-red-300">{taka(d.due)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {finance && (
          <div className="card flex flex-col overflow-hidden p-0">
            <PanelHeader
              title="Top services"
              subtitle={`${finance.billsThisMonth} bill${finance.billsThisMonth === 1 ? "" : "s"} this month`}
              href={linkIf("/dashboard/reports/treatment-status")}
              linkLabel="Report"
            />
            {finance.procedures.length === 0 ? (
              <EmptyPanel icon={<Stethoscope size={20} />} title="No services billed" body="Nothing billed this month yet." />
            ) : (
              <ul className="flex-1 space-y-2.5 px-4 pb-4">
                {finance.procedures.map((p) => {
                  const max = finance.procedures[0].count || 1;
                  return (
                    <li key={p.name}>
                      <div className="mb-1.5 flex items-center justify-between gap-3 text-[13px]">
                        <span className="truncate font-medium text-slate-800 dark:text-slate-200">{p.name}</span>
                        <span className="tabular whitespace-nowrap text-slate-500 dark:text-slate-400">
                          {p.count} · <b className="font-semibold text-slate-900 dark:text-slate-100">{taka(p.amount)}</b>
                        </span>
                      </div>
                      <Bar pct={(p.count / max) * 100} />
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {finance && open("/dashboard/inventory/stock") && (
          <div className="card flex flex-col overflow-hidden p-0">
            <PanelHeader
              title="Low stock"
              subtitle={
                finance.lowStockTotal > 0
                  ? `${finance.lowStockTotal} item${finance.lowStockTotal === 1 ? "" : "s"} at 5 or fewer`
                  : "Items at 5 or fewer"
              }
              href="/dashboard/inventory/stock"
              linkLabel="Stock list"
            />
            {finance.lowStock.length === 0 ? (
              <EmptyPanel icon={<Package size={20} />} title="Nothing running low" body="No stock item is at 5 or fewer." />
            ) : (
              <ul className="flex-1 space-y-2.5 px-4 pb-1">
                {finance.lowStock.map((item) => {
                  const out = item.quantity === 0;
                  const low = item.quantity <= 2;
                  return (
                    <li key={item.id} className="flex items-center gap-3">
                      <span
                        className={`flex h-8 w-8 flex-none items-center justify-center rounded-[10px] ${
                          low ? "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300" : "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300"
                        }`}
                      >
                        {out ? <AlertTriangle size={18} aria-hidden /> : <Package size={18} aria-hidden />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13.5px] font-semibold text-slate-900 dark:text-slate-100">{item.name}</p>
                        <Bar pct={Math.max(4, (item.quantity / 5) * 40)} tone={low ? "danger" : "warning"} className="mt-1.5" />
                      </div>
                      <span className={`whitespace-nowrap text-[13px] font-bold ${low ? "text-red-700 dark:text-red-300" : "text-amber-700 dark:text-amber-300"}`}>
                        {out ? "Out" : `${item.quantity}${item.unit ? ` ${item.unit}` : " left"}`}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            {finance.lowStock.length > 0 && (
              <div className="px-4 pb-4 pt-2.5">
                <Link
                  href="/dashboard/inventory/add"
                  className="btn w-full border border-primary-100 bg-primary-50 text-primary-800 hover:bg-primary-100 dark:border-primary-500/20 dark:bg-primary-500/10 dark:text-primary-200"
                >
                  Add stock
                </Link>
              </div>
            )}
          </div>
        )}

        <div className="card flex flex-col p-0">
          <PanelHeader title="Patients" subtitle="Registrations and visits" href="/dashboard/patients" linkLabel="Patient list" />
          <dl className="grid flex-1 grid-cols-2 gap-2.5 px-4 pb-4">
            <PatientFigure label="Registered" value={data.patients.total.toLocaleString("en-IN")} />
            <PatientFigure
              label="New this month"
              value={data.patients.newThisMonth.toLocaleString("en-IN")}
              delta={change(data.patients.newThisMonth, data.patients.newLastMonthToDate)}
            />
          </dl>
        </div>
      </section>

      {/* ─── Collections (admin and doctor only) ─── */}
      {finance && <FinanceSection finance={finance} incomeHref={linkIf("/dashboard/finance/income")} />}

      {/* ─── Branches (admin, or an owner of branches) ─── */}
      {branches && <BranchesPanel data={branches} showExpenses={open("/dashboard/finance")} />}

    </div>
    </AmountsHidden.Provider>
  );
}

/* ─── The patient in the chair, or next up ─── */
function FocusCard({ data, canWrite }: { data: DashboardData; canWrite: boolean }) {
  const row = data.inChair ?? data.nextPatient;
  const inChair = !!data.inChair;
  // Whoever comes after the focus patient
  const after = data.queue.find((a) => a.id !== row?.id && (!row || a.doctorId === row.doctorId) && ["Pending", "Confirmed"].includes(a.status) && (!row || a.datetime >= row.datetime));

  if (!row) {
    return (
      <section aria-labelledby="focus-empty-heading" className="card flex min-w-0 flex-[1_1_340px] flex-col overflow-hidden p-0">
        <div className="px-4 pb-2.5 pt-3.5">
          <h2 id="focus-empty-heading" className="card-title">Next patient</h2>
          <p className="card-subtitle">Who goes in to the doctor next</p>
        </div>
        <EmptyPanel icon={<Stethoscope size={20} />} title="Queue clear" body="No one is waiting right now." />
      </section>
    );
  }
  const f = data.focus;
  const who = [`PIDN-${row.patientNo}`, f?.gender ? f.gender.charAt(0).toUpperCase() : "", f?.age != null ? String(f.age) : ""].filter(Boolean);

  return (
    <section aria-labelledby="focus-heading" className="card flex min-w-0 flex-[1_1_340px] flex-col overflow-hidden p-0">
      <div className="border-b border-slate-200 bg-slate-50 px-4 py-3.5 dark:border-slate-800 dark:bg-slate-800/40">
        <div className="flex items-center justify-between gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold ${
              inChair ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300" : "bg-white text-slate-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700"
            }`}
          >
            <span className={`h-[7px] w-[7px] rounded-full ${inChair ? "bg-emerald-500 dot-pulse" : "bg-slate-400"}`} aria-hidden />
            {inChair ? "With the doctor" : "Next patient"}
          </span>
          <span className="text-[12px] font-medium text-slate-600 dark:text-slate-300" suppressHydrationWarning>
            {formatTime(row.datetime)} · {row.doctorName}
          </span>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <span className="relative flex h-14 w-14 flex-none items-center justify-center rounded-full border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
            <ClinicOutline className="h-7 w-7 text-slate-500 dark:text-slate-400" fill="currentColor" fillOpacity={0.06} />
          </span>
          <div className="min-w-0">
            <h2 id="focus-heading" className="truncate font-display text-[16px] font-bold text-slate-900 dark:text-slate-50">
              <Link href={`/dashboard/patients/${row.patientId}`} className="hover:text-primary-700 hover:underline">
                {row.patientName}
              </Link>
            </h2>
            <p className="card-subtitle">{who.join(" · ")}</p>
            {row.procedure && (
              <p className="mt-1 text-[12.5px] font-semibold text-slate-700 dark:text-slate-200">
                {row.procedure}
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2.5 px-4 py-3">
        {f && (f.alerts.length > 0 || f.bp) && (
          <div className="flex flex-wrap gap-2">
            {f.alerts.slice(0, 4).map((a) => (
              <span key={a} className="rounded-full bg-red-50 px-2.5 py-1 text-[12px] font-semibold text-red-800 dark:bg-red-500/10 dark:text-red-300">
                {a}
              </span>
            ))}
            {f.bp && (
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[12px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">BP {f.bp}</span>
            )}
          </div>
        )}
        {f?.plan && f.plan.adjusted > 0 && (
          <p className="-mb-1 text-[12px] text-slate-500 dark:text-slate-400">{taka(f.plan.adjusted)} taken off as discount or write-off</p>
        )}
        {f?.plan && f.plan.total > 0 && (
          <div className="flex gap-2.5">
            <MiniFigure label="Billed" value={taka(f.plan.total)} />
            <MiniFigure label="Paid" value={taka(f.plan.paid)} tone="text-primary-700 dark:text-primary-300" />
            <MiniFigure label="Due" value={taka(f.plan.due)} tone={f.plan.due > 0 ? "text-red-700 dark:text-red-300" : undefined} />
          </div>
        )}
        <div className="mt-auto flex flex-wrap gap-2.5">
          {canWrite && (
            <Link href={`/dashboard/appointments/${row.id}?view=prescription`} className="btn-primary h-10 flex-[1_1_150px]">
              <FileText size={16} aria-hidden />
              Write prescription
            </Link>
          )}
          <Link href={`/dashboard/appointments/${row.id}`} className={`${canWrite ? "btn-secondary" : "btn-primary"} h-10 flex-[1_1_110px]`}>
            Open visit
          </Link>
        </div>
        {after && (
          <Link
            href={`/dashboard/appointments/${after.id}`}
            className="group flex items-center gap-3 border-t border-dashed border-slate-200 pt-2.5 dark:border-slate-700"
          >
            <span className={`flex h-8 w-8 flex-none items-center justify-center rounded-[10px] font-display text-[12px] font-bold ${AVATAR}`}>
              {initials(after.patientName)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[12px] text-slate-500 dark:text-slate-400" suppressHydrationWarning>
                {inChair ? "Next patient" : "After that"} · {formatTime(after.datetime)}
              </span>
              <span className="block truncate text-[13.5px] font-semibold text-slate-900 group-hover:text-primary-700 dark:text-slate-100">
                {after.patientName}
                {after.procedure ? ` — ${after.procedure}` : ""}
              </span>
            </span>
            <ChevronRight size={16} aria-hidden className="text-slate-400" />
          </Link>
        )}
      </div>
    </section>
  );
}

/* ─── Collections ─── */
function FinanceSection({ finance, incomeHref }: { finance: NonNullable<DashboardData["finance"]>; incomeHref?: string }) {
  const [range, setRange] = useState<"14" | "month" | "year">("14");
  const hidden = useAmountsHidden();
  const byMonth = range === "year";
  const series = range === "14" ? finance.trend : range === "month" ? finance.monthTrend : finance.yearTrend;
  const pointLabel = (iso: string) => new Date(iso).toLocaleDateString("en-GB", byMonth ? { month: "short", year: "2-digit" } : { day: "numeric", month: "short" });
  const monthChange = change(finance.collectedThisMonth, finance.collectedLastMonthToDate);
  // Of the bills made this month, how much is paid so far. Payments for older bills are in
  // "Collected this month" but not here, so this can't pass 100%.
  const rate = finance.billedThisMonth > 0 ? Math.min(100, Math.round((finance.paidOnMonthBills / finance.billedThisMonth) * 100)) : null;

  const chart = useMemo(() => {
    const W = 700;
    const H = 160;
    const max = Math.max(1, ...series.map((s) => s.amount));
    const step = series.length > 1 ? W / (series.length - 1) : W;
    const pts = series.map((s, i) => [i * step, H - 12 - (s.amount / max) * (H - 30)] as const);
    const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
    const area = `${line} L${W},${H} L0,${H} Z`;
    const peakIdx = series.reduce((best, s, i) => (s.amount > series[best].amount ? i : best), 0);
    return { line, area, peakIdx, peakX: series.length > 1 ? (peakIdx / (series.length - 1)) * 100 : 50, total: series.reduce((n, s) => n + s.amount, 0) };
  }, [series]);
  const peak = series[chart.peakIdx];
  const ticks = useMemo(() => {
    if (series.length === 0) return [];
    const n = Math.min(6, series.length);
    return Array.from({ length: n }, (_, i) => series[Math.round((i * (series.length - 1)) / Math.max(1, n - 1))]);
  }, [series]);

  const methods = [
    { label: "Cash", value: finance.methods.cash, color: "#2449A6" },
    { label: "bKash / Nagad", value: finance.methods.mobile, color: "#18A08D" },
    { label: "Card / POS", value: finance.methods.card, color: "#9BBCF6" },
  ];
  const methodTotal = methods.reduce((n, m) => n + m.value, 0);
  let offset = 0;

  return (
    <section aria-labelledby="collections-heading" className="card overflow-hidden p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
        <div>
          <h2 id="collections-heading" className="card-title">
            Collections
          </h2>
          <p className="card-subtitle">Money received for the active chamber, in taka</p>
        </div>
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2">
          <div className="flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800" role="group" aria-label="Chart range">
            {(
              [
                ["14", "14 days"],
                ["month", "This month"],
                ["year", "12 months"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={range === value}
                onClick={() => setRange(value)}
                className={`h-9 whitespace-nowrap rounded-lg px-3 sm:h-7 text-[12px] font-semibold transition-colors ${
                  range === value ? "bg-white text-slate-900 shadow-soft dark:bg-slate-900 dark:text-slate-100" : "text-slate-600 hover:text-slate-900 dark:text-slate-400"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {incomeHref && (
            <Link href={incomeHref} className="-my-2.5 inline-flex min-h-[44px] items-center whitespace-nowrap text-[13px] font-semibold text-primary-700 hover:text-primary-900 sm:my-0 sm:min-h-0 dark:text-primary-300">
              Income report
            </Link>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-4 px-4 pb-4">
        <div className="min-w-0 flex-[2_1_520px]">
          <div className="mb-2.5 flex flex-wrap gap-6">
            <BigFigure
              label="Collected this month"
              value={taka(finance.collectedThisMonth)}
              note={monthChange === null ? "Nothing to compare yet" : `${monthChange >= 0 ? "▲" : "▼"} ${Math.abs(monthChange)}% vs last month`}
              noteTone={monthChange === null ? undefined : monthChange >= 0 ? "text-primary-700 dark:text-primary-300" : "text-red-700 dark:text-red-300"}
            />
            <BigFigure
              label="Billed this month"
              value={taka(finance.billedThisMonth)}
              note={`${finance.billsThisMonth} bill${finance.billsThisMonth === 1 ? "" : "s"}`}
            />
            <BigFigure label="Paid on this month's bills" value={rate === null ? "—" : `${rate}%`} note={<>{taka(finance.paidOnMonthBills)} of {taka(finance.billedThisMonth)}</>} />
          </div>
          <div className="relative h-[130px] border-b border-slate-200 bg-[linear-gradient(theme(colors.slate.100)_1px,transparent_1px)] bg-[length:100%_32px] dark:border-slate-800 dark:bg-[linear-gradient(theme(colors.slate.800)_1px,transparent_1px)]">
            <svg
              width="100%"
              height="130"
              viewBox="0 0 700 160"
              preserveAspectRatio="none"
              role="img"
              aria-label={hidden ? `${byMonth ? "Monthly" : "Daily"} collections, amounts hidden` : `${byMonth ? "Monthly" : "Daily"} collections, ${formatCurrency(chart.total)} in total${peak && peak.amount > 0 ? `, highest ${formatCurrency(peak.amount)} ${byMonth ? "in" : "on"} ${pointLabel(peak.date)}` : ""}`}
            >
              <defs>
                <linearGradient id="collections-area" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#4378E6" stopOpacity=".18" />
                  <stop offset="1" stopColor="#4378E6" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d={chart.area} fill="url(#collections-area)" />
              <path d={chart.line} fill="none" stroke="#2C5DCB" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </svg>
            {chart.total === 0 && (
              <p className="absolute inset-0 flex items-center justify-center text-[12.5px] text-slate-500 dark:text-slate-400">
                Nothing collected in this period
              </p>
            )}
            {peak && peak.amount > 0 && (
              <div
                className="absolute -top-1.5 -translate-x-1/2 whitespace-nowrap rounded-lg bg-slate-900 px-2 py-1 text-[12px] font-semibold text-white dark:bg-slate-100 dark:text-slate-900"
                style={{ left: `clamp(48px, ${chart.peakX}%, calc(100% - 48px))` }}
                suppressHydrationWarning
              >
                {pointLabel(peak.date)} · {taka(peak.amount)}
              </div>
            )}
          </div>
          <div className="flex justify-between pt-2 text-[12px] text-slate-500 dark:text-slate-400" suppressHydrationWarning>
            {ticks.map((t, i) => (
              <span key={`${t.date}-${i}`}>{i === ticks.length - 1 ? (byMonth ? "This month" : "Today") : pointLabel(t.date)}</span>
            ))}
          </div>
        </div>

        <div className="flex flex-[1_1_280px] flex-col gap-2.5 rounded-xl bg-slate-50 p-4 dark:bg-slate-800/40">
          <p className="text-[13.5px] font-semibold text-slate-900 dark:text-slate-100">By payment method · this month</p>
          <div className="flex flex-wrap items-center gap-5">
            <svg width="96" height="96" viewBox="0 0 36 36" role="img" aria-label={hidden ? "Payment methods, amounts hidden" : methods.map((m) => `${m.label} ${formatCurrency(m.value)}`).join(", ")}>
              <circle cx="18" cy="18" r="15.9" fill="none" stroke="currentColor" strokeWidth="4" className="text-slate-200 dark:text-slate-700" />
              {methodTotal > 0 &&
                methods.map((m) => {
                  const pct = (m.value / methodTotal) * 100;
                  const el = (
                    <circle
                      key={m.label}
                      cx="18"
                      cy="18"
                      r="15.9"
                      fill="none"
                      stroke={m.color}
                      strokeWidth="4"
                      strokeDasharray={`${pct} ${100 - pct}`}
                      strokeDashoffset={-offset}
                      transform="rotate(-90 18 18)"
                    />
                  );
                  offset += pct;
                  return el;
                })}
              <text x="18" y="19.6" textAnchor="middle" fontSize="4.6" fontWeight="700" className={`fill-slate-900 font-display dark:fill-slate-100 ${hidden ? "amount-blur-svg" : ""}`}>
                {formatTakaShort(methodTotal)}
              </text>
            </svg>
            <div className="flex min-w-[150px] flex-1 flex-col gap-2.5 text-[13px]">
              {methods.map((m) => (
                <div key={m.label} className="flex items-center gap-2">
                  <i className="h-2.5 w-2.5 rounded-[3px]" style={{ background: m.color }} aria-hidden />
                  <span className="text-slate-700 dark:text-slate-300">{m.label}</span>
                  <b className="ml-auto font-semibold tabular text-slate-900 dark:text-slate-100">{taka(m.value)}</b>
                  <span className="w-9 text-right text-slate-600 dark:text-slate-400">{methodTotal > 0 ? `${Math.round((m.value / methodTotal) * 100)}%` : "—"}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/** ৳ with k / lakh shorthand, for the chart's centre where space is tight. */
function formatTakaShort(amount: number) {
  if (amount >= 100_000) return `৳${(amount / 100_000).toFixed(2).replace(/\.?0+$/, "")}L`;
  if (amount >= 1_000) return `৳${(amount / 1_000).toFixed(amount >= 10_000 ? 0 : 1)}k`;
  return `৳${Math.round(amount)}`;
}

/* ─── Small parts ─── */
function HeroStat({ href, label, value, note }: { href: string; label: string; value: React.ReactNode; note: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 transition-colors hover:border-slate-300 hover:bg-white dark:border-slate-800 dark:bg-slate-800/40 dark:hover:bg-slate-800"
    >
      <span className="block truncate text-[12px] font-medium text-slate-500 dark:text-slate-400">{label}</span>
      <span className="flex min-w-0 items-baseline gap-2">
        <span className="font-display text-[18px] font-bold leading-snug text-slate-900 tabular dark:text-slate-50">{value}</span>
        <span className="truncate text-[12px] text-slate-500 dark:text-slate-400">{note}</span>
      </span>
    </Link>
  );
}

function Bar({ pct, tone = "primary", className = "" }: { pct: number; tone?: "primary" | "warning" | "danger"; className?: string }) {
  const fill = tone === "danger" ? "bg-red-600" : tone === "warning" ? "bg-amber-500" : "bg-primary-600";
  return (
    <div className={`h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800 ${className}`}>
      <div className={`h-full rounded-full ${fill}`} style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
    </div>
  );
}

function BigFigure({ label, value, note, noteTone }: { label: string; value: React.ReactNode; note: React.ReactNode; noteTone?: string }) {
  return (
    <div>
      <p className="text-[12px] text-slate-500 dark:text-slate-400">{label}</p>
      <p className="font-display text-[19px] font-extrabold leading-tight text-slate-900 tabular dark:text-slate-50">{value}</p>
      <p className={`text-[12px] font-semibold ${noteTone ?? "font-normal text-slate-500 dark:text-slate-400"}`}>{note}</p>
    </div>
  );
}

function MiniFigure({ label, value, tone }: { label: string; value: React.ReactNode; tone?: string }) {
  return (
    <div className="flex-1 rounded-lg bg-slate-50 px-2.5 py-1.5 dark:bg-slate-800/50">
      <p className="text-[12px] text-slate-500 dark:text-slate-400">{label}</p>
      <p className={`font-display text-[14px] font-bold tabular ${tone ?? "text-slate-900 dark:text-slate-100"}`}>{value}</p>
    </div>
  );
}

function PanelHeader({ title, subtitle, href, linkLabel }: { title: string; subtitle?: React.ReactNode; href?: string; linkLabel?: string }) {
  return (
    <div className="flex items-start justify-between gap-3 px-4 pb-2.5 pt-3.5">
      <div className="min-w-0">
        <h2 className="card-title">{title}</h2>
        {subtitle && <p className="card-subtitle">{subtitle}</p>}
      </div>
      {href && (
        <Link href={href} className="-my-2.5 inline-flex min-h-[44px] items-center whitespace-nowrap text-[13px] font-semibold text-primary-700 hover:text-primary-900 sm:my-0 sm:min-h-0 dark:text-primary-300">
          {linkLabel ?? "View all"}
        </Link>
      )}
    </div>
  );
}

function PatientFigure({ label, value, icon, delta }: { label: string; value: string; icon?: React.ReactNode; delta?: number | null }) {
  return (
    <div className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800/50">
      <dt className="flex items-center gap-1.5 text-[12px] text-slate-600 dark:text-slate-400">
        {icon}
        {label}
      </dt>
      <dd className="mt-1 flex items-baseline gap-2">
        <span className="font-display text-[17px] font-bold text-slate-900 tabular dark:text-slate-50">{value}</span>
        {delta != null && (
          <span className={`text-[12px] font-semibold ${delta >= 0 ? "text-primary-700 dark:text-primary-300" : "text-red-700 dark:text-red-300"}`}>
            {delta >= 0 ? "▲" : "▼"} {Math.abs(delta)}%
          </span>
        )}
      </dd>
    </div>
  );
}

function EmptyPanel({
  icon,
  title,
  body,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
  action?: { href: string; label: string };
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 px-4 pb-4 pt-1">
      <div className="flex h-9 w-9 flex-none items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">{icon}</div>
      {/* Wide enough to read: on a phone the action drops below instead of squeezing it */}
      <div className="min-w-[12rem] flex-1">
        <p className="text-[13.5px] font-semibold text-slate-900 dark:text-slate-100">{title}</p>
        <p className="text-[12px] text-slate-500 dark:text-slate-400">{body}</p>
      </div>
      {action && (
        <Link href={action.href} className="btn-secondary btn-sm">
          <Plus size={14} aria-hidden />
          {action.label}
        </Link>
      )}
    </div>
  );
}

/** The stethoscope outline used on the hero and the patient card. */
function ClinicOutline({ className = "" }: { className?: string; fill?: string; fillOpacity?: number }) {
  return <Stethoscope aria-hidden className={className} strokeWidth={0.9} />;
}
