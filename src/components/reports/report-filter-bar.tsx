import Link from "next/link";
import { prisma } from "@/lib/db";
import { DOCTOR_WHERE } from "@/lib/access";
import { quickRanges, type ReportFilters } from "@/lib/report-filters";

/**
 * Date range, doctor and chamber filters for a report. A plain GET form, so the
 * filters live in the URL and a filtered report can be bookmarked or shared.
 */
export async function ReportFilterBar({
  path,
  filters,
  showDoctor = true,
  showChamber = true,
  showDates = true,
  allowAllTime = false,
  keepParams = {},
}: {
  path: string;
  filters: ReportFilters & { allTime?: boolean };
  showDoctor?: boolean;
  showChamber?: boolean;
  showDates?: boolean;
  allowAllTime?: boolean;
  /** Other filters of the page (search, status) kept when the range changes */
  keepParams?: Record<string, string>;
}) {
  const [doctors, chambers] = await Promise.all([
    showDoctor
      ? prisma.user.findMany({
          where: DOCTOR_WHERE,
          select: { id: true, firstName: true, lastName: true },
          orderBy: { firstName: "asc" },
        })
      : [],
    showChamber ? prisma.chamber.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }) : [],
  ]);
  const keep = (extra: Record<string, string>) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(keepParams)) if (v) q.set(k, v);
    if (filters.doctorId) q.set("doctor", String(filters.doctorId));
    if (filters.chamberId) q.set("chamber", String(filters.chamberId));
    for (const [k, v] of Object.entries(extra)) q.set(k, v);
    return `${path}?${q.toString()}`;
  };

  return (
    <div className="no-print card space-y-3">
      {showDates && (
        <div className="flex flex-wrap gap-1.5">
          {quickRanges().map((r) => {
            const active = !filters.allTime && filters.from === r.from && filters.to === r.to;
            return (
              <Link
                key={r.label}
                href={keep({ from: r.from, to: r.to })}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                  active
                    ? "border-primary-600 bg-primary-600 text-white"
                    : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
              >
                {r.label}
              </Link>
            );
          })}
          {allowAllTime && (
            <Link
              href={keep({})}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                filters.allTime
                  ? "border-primary-600 bg-primary-600 text-white"
                  : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              All time
            </Link>
          )}
        </div>
      )}
      <form method="get" action={path} className="flex flex-wrap items-end gap-3">
        {Object.entries(keepParams).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
        {showDates && (
          <>
            <div>
              <label className="form-label" htmlFor="rf-from">From</label>
              <input id="rf-from" type="date" name="from" defaultValue={filters.allTime ? "" : filters.from} className="form-input" />
            </div>
            <div>
              <label className="form-label" htmlFor="rf-to">To</label>
              <input id="rf-to" type="date" name="to" defaultValue={filters.allTime ? "" : filters.to} className="form-input" />
            </div>
          </>
        )}
        {showDoctor && (
          <div>
            <label className="form-label" htmlFor="rf-doctor">Doctor</label>
            <select id="rf-doctor" name="doctor" defaultValue={filters.doctorId ?? ""} className="form-input w-48">
              <option value="">All doctors</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {`${d.firstName} ${d.lastName}`.trim()}
                </option>
              ))}
            </select>
          </div>
        )}
        {showChamber && chambers.length > 1 && (
          <div>
            <label className="form-label" htmlFor="rf-chamber">Chamber</label>
            <select id="rf-chamber" name="chamber" defaultValue={filters.chamberId ?? ""} className="form-input w-48">
              <option value="">All chambers</option>
              {chambers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        )}
        <button type="submit" className="btn-primary">Apply</button>
        <Link href={path} className="btn-ghost">Reset</Link>
      </form>
    </div>
  );
}
