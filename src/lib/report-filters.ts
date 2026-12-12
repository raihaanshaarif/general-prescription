import { clinicDayStart, dateKey } from "./clinic-time";

/** Filters every report page reads from its URL: ?from=&to=&doctor=&chamber= */
export type ReportSearch = { from?: string; to?: string; doctor?: string; chamber?: string; range?: string; page?: string };

export interface ReportFilters {
  from: string;
  to: string;
  doctorId: number | null;
  chamberId: number | null;
  /** Prisma date filter covering whole days in the clinic's time zone */
  dates: { gte: Date; lt: Date };
  label: string;
}

const isDay = (d?: string) => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d);

function shiftDays(day: string, days: number) {
  const d = new Date(`${day}T12:00:00`);
  d.setDate(d.getDate() + days);
  return dateKey(d);
}

/** Start of the clinic day as a moment, in the clinic's time zone whatever the server's clock. */
const dayStart = clinicDayStart;

/**
 * Reads the filters, defaulting to the current month. `defaultRange` "all" means
 * no date limit unless one is chosen (for reports such as dues that are about now).
 */
export function parseReportFilters(sp: ReportSearch, defaultRange: "month" | "all" = "month"): ReportFilters & { allTime: boolean } {
  const today = dateKey();
  const monthStart = `${today.slice(0, 8)}01`;
  let from = isDay(sp.from) ? sp.from! : "";
  let to = isDay(sp.to) ? sp.to! : "";
  let allTime = false;
  if (!from && !to) {
    if (defaultRange === "all") allTime = true;
    else {
      from = monthStart;
      to = today;
    }
  }
  if (from && !to) to = today;
  if (to && !from) from = "2000-01-01";
  if (from > to) [from, to] = [to, from];

  const doctorId = parseInt(sp.doctor || "");
  const chamberId = parseInt(sp.chamber || "");
  const dates = allTime
    ? { gte: new Date("2000-01-01T00:00:00Z"), lt: new Date("2100-01-01T00:00:00Z") }
    : { gte: dayStart(from), lt: dayStart(shiftDays(to, 1)) };
  const fmt = (d: string) => d.split("-").reverse().join("/");
  return {
    from,
    to,
    doctorId: Number.isInteger(doctorId) ? doctorId : null,
    chamberId: Number.isInteger(chamberId) ? chamberId : null,
    dates,
    allTime,
    label: allTime ? "All time" : from === to ? fmt(from) : `${fmt(from)} to ${fmt(to)}`,
  };
}

/** Quick ranges shown above every report. */
export function quickRanges() {
  const today = dateKey();
  const d = new Date(`${today}T12:00:00`);
  const monthStart = `${today.slice(0, 8)}01`;
  const lastMonthEnd = shiftDays(monthStart, -1);
  const lastMonthStart = `${lastMonthEnd.slice(0, 8)}01`;
  const weekStart = shiftDays(today, -((d.getDay() + 1) % 7)); // weeks start on Saturday in Bangladesh
  return [
    { label: "Today", from: today, to: today },
    { label: "This week", from: weekStart, to: today },
    { label: "This month", from: monthStart, to: today },
    { label: "Last month", from: lastMonthStart, to: lastMonthEnd },
    { label: "This year", from: `${today.slice(0, 4)}-01-01`, to: today },
  ];
}
