"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";

interface Appointment {
  id: number;
  datetime: string;
  status: string;
  serial?: number | null;
  patientId?: number;
  patient: { name: string };
  doctor?: { firstName: string; lastName: string };
}

/** Only bookings that have not started can be moved by dragging. */
const canMove = (a: Appointment) => a.status === "Pending" || a.status === "Confirmed";

const pad = (n: number) => String(n).padStart(2, "0");
const dayKey = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
const timeLabel = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true });

export default function CalendarPage() {
  const router = useRouter();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [dragId, setDragId] = useState<number | null>(null);
  const [overDay, setOverDay] = useState<number | null>(null);
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const load = useCallback(() => {
    const from = new Date(year, month, 1).toISOString();
    const to = new Date(year, month + 1, 1).toISOString();
    fetch(`/api/appointments?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`)
      .then((r) => (r.ok ? r.json() : []))
      .then(setAppointments);
  }, [year, month]);
  useEffect(load, [load]);

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = new Date();

  const prevMonth = () => setCurrentDate(new Date(year, month - 1, 1));
  const nextMonth = () => setCurrentDate(new Date(year, month + 1, 1));

  const getAppointmentsForDay = (day: number) =>
    appointments
      .filter((a) => {
        const d = new Date(a.datetime);
        return d.getFullYear() === year && d.getMonth() === month && d.getDate() === day;
      })
      .sort((a, b) => a.datetime.localeCompare(b.datetime));

  /** Move an appointment to another day, keeping its time. Asks before a double booking. */
  const moveTo = async (id: number, day: number) => {
    const appt = appointments.find((a) => a.id === id);
    if (!appt) return;
    const old = new Date(appt.datetime);
    if (old.getFullYear() === year && old.getMonth() === month && old.getDate() === day) return;
    // Same clock time on the new day, sent with its time zone so the server can't misread it
    const datetime = new Date(year, month, day, old.getHours(), old.getMinutes()).toISOString();
    const send = (force: boolean) =>
      fetch(`/api/appointments/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ datetime, force }),
      });
    let res = await send(false);
    if (res.status === 409) {
      const body = await res.json().catch(() => null);
      if (!body?.needsConfirm) {
        setNotice({ tone: "error", text: body?.error || "Could not move the appointment" });
        return;
      }
      if (!window.confirm(`${(body.conflicts ?? []).join("\n")}\n\nMove it anyway?`)) return;
      res = await send(true);
    }
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      setNotice({ tone: "error", text: body?.error || "Could not move the appointment" });
      return;
    }
    const moved = await res.json();
    setNotice({
      tone: "ok",
      text: `${appt.patient?.name ?? "Appointment"} moved to ${new Date(moved.datetime).toLocaleDateString("en-GB")}${moved.serial ? `, serial ${moved.serial}` : ""}.`,
    });
    load();
  };

  const monthName = currentDate.toLocaleString("default", { month: "long", year: "numeric" });
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  return (
    <div className="space-y-5">
      <div className="page-header">
        <div>
          <h1 className="page-title">Calendar</h1>
          <p className="page-subtitle">Click a day to book on it. Drag a pending appointment to another day to move it.</p>
        </div>
        <Link href="/dashboard/appointments/add" className="btn-primary">
          <Plus size={15} />
          New Appointment
        </Link>
      </div>

      {notice && (
        <div
          role="status"
          className={`rounded-lg border px-4 py-2.5 text-[13px] ${
            notice.tone === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
              : "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
          }`}
        >
          {notice.text}
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200/60 overflow-hidden">
        {/* Month navigation */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <button onClick={prevMonth} className="p-1.5 hover:bg-slate-100 rounded-lg transition-colors" aria-label="Previous month">
            <ChevronLeft size={18} className="text-slate-500" />
          </button>
          <h3 className="text-sm font-semibold text-slate-800">{monthName}</h3>
          <button onClick={nextMonth} className="p-1.5 hover:bg-slate-100 rounded-lg transition-colors" aria-label="Next month">
            <ChevronRight size={18} className="text-slate-500" />
          </button>
        </div>

        {/* Day headers */}
        <div className="grid grid-cols-7 border-b border-slate-100">
          {days.map((d) => (
            <div key={d} className="px-2 py-2 text-center text-[11px] font-semibold text-slate-400 uppercase">
              {d}
            </div>
          ))}
        </div>

        {/* Calendar grid */}
        <div className="grid grid-cols-7">
          {/* Empty cells for days before month starts */}
          {Array.from({ length: firstDay }).map((_, i) => (
            <div key={`empty-${i}`} className="min-h-[80px] border-b border-r border-slate-50 bg-slate-50/30"></div>
          ))}

          {/* Day cells */}
          {Array.from({ length: daysInMonth }).map((_, i) => {
            const day = i + 1;
            const dayAppts = getAppointmentsForDay(day);
            const isToday = today.getFullYear() === year && today.getMonth() === month && today.getDate() === day;
            const shown = expanded === day ? dayAppts : dayAppts.slice(0, 3);

            return (
              <div
                key={day}
                data-day={day}
                onClick={(e) => {
                  // A click on the day itself (not on an appointment) books on that day
                  if ((e.target as HTMLElement).closest("a,button")) return;
                  router.push(`/dashboard/appointments/add?date=${dayKey(year, month, day)}`);
                }}
                onDragOver={(e) => {
                  if (dragId === null) return;
                  e.preventDefault();
                  if (overDay !== day) setOverDay(day);
                }}
                onDragLeave={() => setOverDay((d) => (d === day ? null : d))}
                onDrop={(e) => {
                  e.preventDefault();
                  const id = dragId;
                  setDragId(null);
                  setOverDay(null);
                  if (id !== null) moveTo(id, day);
                }}
                title="Click to book on this day"
                className={`group min-h-[80px] cursor-pointer border-b border-r border-slate-50 p-1.5 transition-colors hover:bg-slate-50/70 ${
                  isToday ? "bg-primary-50/50" : ""
                } ${overDay === day ? "!bg-primary-100/70 ring-2 ring-inset ring-primary-400" : ""}`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`inline-flex items-center justify-center w-6 h-6 text-xs rounded-full ${
                      isToday ? "bg-primary-600 text-white font-bold" : "text-slate-600"
                    }`}
                  >
                    {day}
                  </span>
                  <Plus size={13} className="text-primary-500 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
                </div>
                <div className="mt-1 space-y-0.5">
                  {shown.map((a) => (
                    <Link
                      key={a.id}
                      href={`/dashboard/appointments/${a.id}`}
                      draggable={canMove(a)}
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = "move";
                        e.dataTransfer.setData("text/plain", String(a.id));
                        setDragId(a.id);
                      }}
                      onDragEnd={() => {
                        setDragId(null);
                        setOverDay(null);
                      }}
                      title={`${timeLabel(a.datetime)} ${a.patient?.name ?? ""}${a.doctor ? ` with ${a.doctor.firstName} ${a.doctor.lastName}` : ""}${canMove(a) ? " (drag to move)" : ""}`}
                      className={`block px-1.5 py-0.5 rounded text-[10px] truncate transition-colors ${canMove(a) ? "cursor-grab active:cursor-grabbing" : ""} ${
                        dragId === a.id ? "opacity-40" : ""
                      } ${
                        a.status === "Completed"
                          ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                          : a.status === "Cancelled"
                          ? "bg-slate-50 text-slate-400 line-through"
                          : a.status === "Pending"
                          ? "bg-amber-50 text-amber-700 hover:bg-amber-100"
                          : "bg-primary-50 text-primary-700 hover:bg-primary-100"
                      }`}
                    >
                      {a.serial ? <span className="font-mono font-semibold">{a.serial}. </span> : null}
                      {timeLabel(a.datetime)} {a.patient?.name || "Patient"}
                    </Link>
                  ))}
                  {dayAppts.length > 3 && (
                    <button
                      type="button"
                      onClick={() => setExpanded(expanded === day ? null : day)}
                      className="px-1.5 text-[10px] font-medium text-primary-700 hover:underline"
                    >
                      {expanded === day ? "Show less" : `+${dayAppts.length - 3} more`}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
