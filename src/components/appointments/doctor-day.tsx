"use client";

import { useEffect, useState } from "react";

type Booking = { id: number; datetime: string; status: string; serial: number | null; patient: { name: string } };

const HOURS = Array.from({ length: 14 }, (_, i) => 8 + i); // 8 AM to 9 PM
const pad = (n: number) => String(n).padStart(2, "0");
const hourLabel = (h: number) => `${((h + 11) % 12) + 1}${h < 12 ? "am" : "pm"}`;
const timeLabel = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true });

/**
 * The chosen doctor's day while booking: how many are booked, who, and when,
 * so the receptionist sees how full the day is. Clicking an hour sets the
 * time to the next free quarter hour in it.
 */
export function DoctorDay({
  doctorId,
  doctorName,
  datetime,
  onPickTime,
}: {
  doctorId: string;
  doctorName: string;
  datetime: string;
  onPickTime: (value: string) => void;
}) {
  const day = datetime.slice(0, 10);
  const [bookings, setBookings] = useState<Booking[] | null>(null);

  useEffect(() => {
    if (!doctorId || !/^\d{4}-\d{2}-\d{2}$/.test(day)) {
      setBookings(null);
      return;
    }
    const from = new Date(`${day}T00:00`);
    const to = new Date(from);
    to.setDate(to.getDate() + 1);
    let alive = true;
    fetch(`/api/appointments?doctor=${doctorId}&from=${from.toISOString()}&to=${to.toISOString()}`)
      .then((r) => (r.ok ? r.json() : []))
      .then((list: Booking[]) => {
        if (!alive) return;
        setBookings(list.filter((b) => b.status !== "Cancelled").sort((a, b) => a.datetime.localeCompare(b.datetime)));
      })
      .catch(() => alive && setBookings([]));
    return () => {
      alive = false;
    };
  }, [doctorId, day]);

  if (!doctorId || !bookings) return null;

  const chosenHour = parseInt(datetime.slice(11, 13));
  const inHour = (h: number) => bookings.filter((b) => new Date(b.datetime).getHours() === h);
  const nextSerial = (bookings.reduce((m, b) => Math.max(m, b.serial ?? 0), 0) || 0) + 1;

  const pick = (h: number) => {
    const taken = inHour(h).map((b) => new Date(b.datetime).getMinutes());
    const minute = [0, 15, 30, 45].find((m) => !taken.includes(m)) ?? 0;
    onPickTime(`${day}T${pad(h)}:${pad(minute)}`);
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-700 dark:bg-slate-900/40">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
        <span className="font-medium text-slate-800 dark:text-slate-100">
          {doctorName ? `${doctorName}'s day` : "The doctor's day"} on {new Date(`${day}T12:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}
        </span>
        <span className="text-slate-500">
          {bookings.length === 0 ? "nothing booked yet" : `${bookings.length} booked`} • this booking will be serial {nextSerial}
        </span>
      </div>
      <div className="grid grid-cols-7 gap-1 sm:grid-cols-[repeat(14,minmax(0,1fr))]">
        {HOURS.map((h) => {
          const list = inHour(h);
          const busy = list.length >= 4;
          return (
            <button
              key={h}
              type="button"
              onClick={() => pick(h)}
              title={list.length ? list.map((b) => `${timeLabel(b.datetime)} ${b.patient.name}`).join("\n") : `Book at ${hourLabel(h)}`}
              aria-pressed={chosenHour === h}
              className={`flex min-h-[52px] flex-col items-center justify-start rounded-md border px-0.5 py-1 text-[11px] leading-tight transition-colors ${
                chosenHour === h
                  ? "border-primary-600 bg-primary-600 text-white"
                  : busy
                    ? "border-red-200 bg-red-50 text-red-800 hover:bg-red-100 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
                    : list.length
                      ? "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-900 dark:bg-amber-500/10 dark:text-amber-200"
                      : "border-slate-200 bg-white text-slate-500 hover:border-primary-300 hover:bg-primary-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
              }`}
            >
              <span className="font-semibold">{hourLabel(h)}</span>
              {list.length > 0 && <span className="mt-0.5 text-[10px] opacity-90">{list.length} booked</span>}
            </button>
          );
        })}
      </div>
      {bookings.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {bookings.map((b) => (
            <li key={b.id} className="rounded-full bg-white px-2 py-0.5 text-[11px] text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700">
              {b.serial ? <span className="font-mono font-semibold">{b.serial}. </span> : null}
              {timeLabel(b.datetime)} {b.patient.name}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
