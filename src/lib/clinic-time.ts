/**
 * The app's time zone: Asia/Dhaka, or CLINIC_TIME_ZONE when set. Every clinic shares it.
 * On the server it is also put in process.env.TZ, so "today", midnight and
 * every local date the server works out follow the clinic, not the host's clock.
 */
export const DEFAULT_TIME_ZONE = "Asia/Dhaka";

function isValidZone(zone: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** Point the server's clock at the clinic's time zone. */
export function applyClinicTimeZone(zone?: string | null) {
  if (typeof window !== "undefined") return;
  const tz = zone && isValidZone(zone) ? zone : DEFAULT_TIME_ZONE;
  process.env.TZ = tz;
}

/**
 * "YYYY-MM-DD" for a moment, in the clinic's time zone on the server and the
 * browser's own zone on the client. Use this instead of toISOString().slice(0, 10),
 * which gives the UTC date: wrong between midnight and 6 AM in Dhaka.
 */
export function dateKey(date: Date = new Date()): string {
  const tz = typeof window === "undefined" ? process.env.TZ || DEFAULT_TIME_ZONE : undefined;
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

/** "YYYYMMDD" for bill, receipt and adjustment numbers. */
export const dateStamp = (date: Date = new Date()) => dateKey(date).replace(/-/g, "");

/** The clinic's zone name on the server. */
const clinicZone = () => process.env.TZ || DEFAULT_TIME_ZONE;

/**
 * Midnight at the start of a clinic day ("YYYY-MM-DD") as an exact moment, worked
 * out from the clinic's zone itself, so it is right even when the server's own
 * clock runs in UTC.
 */
export function clinicDayStart(day: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: clinicZone(),
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(new Date(guess))
      .map((p) => [p.type, p.value]),
  );
  const asLocal = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return new Date(guess - (asLocal - guess));
}
