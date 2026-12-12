import Link from "next/link";
import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { ShieldCheck } from "lucide-react";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isAdmin } from "@/lib/access";
import { formatDateTime } from "@/lib/utils";

const PAGE_SIZE = 30;

type Search = { tab?: string; page?: string; user?: string; patient?: string; from?: string; to?: string };

const FIELD_LABELS: Record<string, string> = {
  chiefComplaints: "Chief complaints",
  systemicAlerts: "Medical alerts",
  dentalHistory: "Dental history",
  investigations: "Investigations",
  onExamination: "On examination",
  diagnosis: "Diagnosis",
  treatmentPlans: "Treatment plan",
  medicines: "Medicines",
  suggestions: "Advice",
  nextVisitDate: "Next visit",
  specialNote: "Special note",
  referral: "Referral",
  vitals: "Vitals",
  subtotal: "Subtotal",
  discountValue: "Discount",
  discountType: "Discount type",
  discountReason: "Discount reason",
  netAmount: "Net amount",
  paidAmount: "Paid",
  dueAmount: "Due",
  billStatus: "Status",
};

function short(value: unknown): string {
  if (value === null || value === undefined || value === "") return "empty";
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return text.length > 120 ? `${text.slice(0, 117)}...` : text;
}

/** Fields whose value differs between the two snapshots. */
function changedFields(before: unknown, after: unknown) {
  const b = (before && typeof before === "object" ? before : {}) as Record<string, unknown>;
  const a = (after && typeof after === "object" ? after : {}) as Record<string, unknown>;
  const keys = Array.from(new Set([...Object.keys(b), ...Object.keys(a)])).filter(
    (k) => !["id", "appointmentId", "patientId", "medicineHistory", "planRecords"].includes(k)
  );
  return keys
    .filter((k) => JSON.stringify(b[k] ?? null) !== JSON.stringify(a[k] ?? null))
    .map((k) => ({ key: k, label: FIELD_LABELS[k] ?? k, before: short(b[k]), after: short(a[k]) }));
}

function dayRange(from?: string, to?: string): Prisma.DateTimeFilter | undefined {
  const valid = (d?: string) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : undefined);
  const f = valid(from);
  const t = valid(to);
  if (!f && !t) return undefined;
  return {
    ...(f && { gte: new Date(`${f}T00:00:00`) }),
    ...(t && { lt: new Date(new Date(`${t}T00:00:00`).getTime() + 86_400_000) }),
  };
}

export default async function AuditLogPage(props: { searchParams: Promise<Search> }) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!isAdmin(session.user as any)) redirect("/dashboard");

  const sp = await props.searchParams;
  const tab = sp.tab === "changes" ? "changes" : "access";
  const page = Math.max(1, parseInt(sp.page || "1") || 1);
  const userId = parseInt(sp.user || "");
  const patientId = parseInt(sp.patient || "");
  const createdAt = dayRange(sp.from, sp.to);
  const filter = {
    ...(Number.isInteger(userId) && { userId }),
    ...(Number.isInteger(patientId) && { patientId }),
    ...(createdAt && { createdAt }),
  };

  const users = await prisma.user.findMany({
    select: { id: true, firstName: true, lastName: true, userType: true },
    orderBy: { firstName: "asc" },
  });
  const userName = new Map(users.map((u) => [u.id, `${u.firstName} ${u.lastName}`.trim()]));

  let total = 0;
  let accessRows: Awaited<ReturnType<typeof prisma.auditLog.findMany>> = [];
  let changeRows: Awaited<ReturnType<typeof prisma.recordVersion.findMany>> = [];
  if (tab === "access") {
    [total, accessRows] = await Promise.all([
      prisma.auditLog.count({ where: filter }),
      prisma.auditLog.findMany({ where: filter, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    ]);
  } else {
    [total, changeRows] = await Promise.all([
      prisma.recordVersion.count({ where: filter }),
      prisma.recordVersion.findMany({ where: filter, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    ]);
  }

  const patientIds = Array.from(
    new Set([...accessRows, ...changeRows].map((r) => r.patientId).filter((id): id is number => id !== null))
  );
  const patients = await prisma.patient.findMany({ where: { id: { in: patientIds } }, select: { id: true, patientNo: true, name: true } });
  const patientName = new Map(patients.map((p) => [p.id, p.name]));
  const patientNo = new Map(patients.map((p) => [p.id, p.patientNo]));

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const link = (changes: Partial<Search>) => {
    const q = new URLSearchParams();
    const merged = { ...sp, tab, ...changes };
    for (const [k, v] of Object.entries(merged)) if (v) q.set(k, String(v));
    return `/dashboard/settings/audit-log?${q.toString()}`;
  };

  return (
    <div className="space-y-5">
      <div className="page-header">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-600">
            <ShieldCheck size={20} className="text-white" />
          </div>
          <div>
            <h1 className="page-title">Audit Log</h1>
            <p className="page-subtitle">Who opened which patient, and every change to prescriptions and bills</p>
          </div>
        </div>
      </div>

      <div className="flex gap-1 border-b border-slate-200 dark:border-slate-800">
        {[
          { key: "access", label: "Access log" },
          { key: "changes", label: "Change history" },
        ].map((t) => (
          <Link
            key={t.key}
            href={link({ tab: t.key, page: undefined })}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${
              tab === t.key
                ? "border-primary-600 text-primary-700 dark:text-primary-300"
                : "border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </div>

      <form method="get" className="card flex flex-wrap items-end gap-3">
        <input type="hidden" name="tab" value={tab} />
        <div>
          <label className="form-label" htmlFor="al-user">User</label>
          <select id="al-user" name="user" defaultValue={sp.user || ""} className="form-input w-48">
            <option value="">Everyone</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {`${u.firstName} ${u.lastName}`.trim()} ({u.userType})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="form-label" htmlFor="al-patient">Patient ID</label>
          <input id="al-patient" name="patient" inputMode="numeric" defaultValue={sp.patient || ""} placeholder="e.g. 12" className="form-input w-28" />
        </div>
        <div>
          <label className="form-label" htmlFor="al-from">From</label>
          <input id="al-from" type="date" name="from" defaultValue={sp.from || ""} className="form-input" />
        </div>
        <div>
          <label className="form-label" htmlFor="al-to">To</label>
          <input id="al-to" type="date" name="to" defaultValue={sp.to || ""} className="form-input" />
        </div>
        <button type="submit" className="btn-primary">Filter</button>
        <Link href={`/dashboard/settings/audit-log?tab=${tab}`} className="btn-ghost">Clear</Link>
      </form>

      <div className="card p-0">
        <div className="table-container">
          {tab === "access" ? (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>User</th>
                  <th>Action</th>
                  <th>Patient</th>
                  <th>Result</th>
                  <th>IP</th>
                </tr>
              </thead>
              <tbody>
                {accessRows.map((r) => (
                  <tr key={r.id}>
                    <td className="whitespace-nowrap">{formatDateTime(r.createdAt)}</td>
                    <td>{r.userId ? userName.get(r.userId) ?? `User ${r.userId}` : "Unknown"}</td>
                    <td className="font-mono text-xs">{r.action}</td>
                    <td>
                      {r.patientId ? (
                        <Link href={`/dashboard/patients/${r.patientId}`} className="text-primary-700 hover:underline dark:text-primary-300">
                          {patientName.get(r.patientId) ?? "Deleted"} <span className="font-mono text-xs text-slate-400">{patientNo.has(r.patientId) ? `PIDN-${patientNo.get(r.patientId)}` : ""}</span>
                        </Link>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    <td>
                      <span className={`badge ${r.allowed ? "badge-completed" : "badge-danger"}`}>{r.allowed ? "Allowed" : "Denied"}</span>
                    </td>
                    <td className="font-mono text-xs text-slate-500">{r.ip ?? "-"}</td>
                  </tr>
                ))}
                {accessRows.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">No entries for this filter</td>
                  </tr>
                )}
              </tbody>
            </table>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>User</th>
                  <th>Record</th>
                  <th>Patient</th>
                  <th>What changed</th>
                </tr>
              </thead>
              <tbody>
                {changeRows.map((r) => {
                  const fields = changedFields(r.before, r.after);
                  const after = (r.after ?? r.before) as Record<string, unknown> | null;
                  const record =
                    r.entity === "bill"
                      ? `Bill ${String(after?.billNumber ?? `#${r.entityId}`)}`
                      : `Prescription #${r.entityId}`;
                  return (
                    <tr key={r.id} className="align-top">
                      <td className="whitespace-nowrap">{formatDateTime(r.createdAt)}</td>
                      <td>{r.userId ? userName.get(r.userId) ?? `User ${r.userId}` : "Unknown"}</td>
                      <td className="whitespace-nowrap">
                        {record}{" "}
                        <span className={`badge ${r.action === "delete" ? "badge-danger" : r.action === "create" ? "badge-info" : "badge-neutral"}`}>
                          {r.action === "create" ? "Created" : r.action === "delete" ? "Removed" : "Edited"}
                        </span>
                      </td>
                      <td>
                        {r.patientId ? (
                          <Link href={`/dashboard/patients/${r.patientId}`} className="text-primary-700 hover:underline dark:text-primary-300">
                            {patientName.get(r.patientId) ?? "Deleted"}
                          </Link>
                        ) : (
                          "-"
                        )}
                      </td>
                      <td className="text-xs">
                        {r.action === "update" ? (
                          <ul className="space-y-1">
                            {fields.slice(0, 8).map((f) => (
                              <li key={f.key}>
                                <span className="font-medium text-slate-700 dark:text-slate-200">{f.label}:</span>{" "}
                                <span className="text-red-600 line-through dark:text-red-400">{f.before}</span>{" "}
                                <span className="text-emerald-700 dark:text-emerald-400">{f.after}</span>
                              </li>
                            ))}
                            {fields.length > 8 && <li className="text-slate-400">and {fields.length - 8} more fields</li>}
                          </ul>
                        ) : (
                          <span className="text-slate-500">{fields.map((f) => f.label).slice(0, 6).join(", ") || "-"}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {changeRows.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">No changes recorded for this filter</td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500 dark:border-slate-800">
            <span>
              Page {page} of {totalPages} ({total} entries)
            </span>
            <div className="flex gap-2">
              {page > 1 && <Link href={link({ page: String(page - 1) })} className="btn-secondary btn-sm">Previous</Link>}
              {page < totalPages && <Link href={link({ page: String(page + 1) })} className="btn-secondary btn-sm">Next</Link>}
            </div>
          </div>
        )}
      </div>
      <p className="text-xs text-slate-400">
        Entries are kept for 6 years. Payments, discounts and write-offs are also recorded in each patient&apos;s ledger.
      </p>
    </div>
  );
}
