import { PagedBody } from "@/components/pagination";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Prisma } from "@prisma/client";
import { UserPlus } from "lucide-react";
import { DOCTOR_WHERE } from "@/lib/access";

const ROLES = [
  { key: "all", label: "Everyone" },
  { key: "doctor", label: "Doctors" },
  { key: "admin", label: "Admins" },
  { key: "staff", label: "Staff" },
  { key: "supervisor", label: "Supervisors" },
] as const;

/** Doctors, admins, staff and supervisors in one list, filtered by role and search. */
export default async function TeamPage({ searchParams }: { searchParams: Promise<{ role?: string; q?: string }> }) {
  const sp = await searchParams;
  const role = ROLES.some((r) => r.key === sp.role) ? (sp.role as (typeof ROLES)[number]["key"]) : "all";
  const q = (sp.q ?? "").trim();
  const session = await auth();
  if (!session?.user) redirect("/login");

  const user = session.user as any;
  const isAdmin = user.userType === "admin";

  let where: Prisma.UserWhereInput = {};
  if (user.userType === "doctor") {
    // Themselves, staff they added, and the staff of the chambers they work at
    where = {
      OR: [
        { doctorId: user.id },
        { id: user.id },
        { staffChambers: { some: { chamber: { doctorChambers: { some: { doctorId: Number(user.id) } } } } } },
      ],
    };
  }

  const filters: Prisma.UserWhereInput[] = [where];
  if (role === "doctor") filters.push(DOCTOR_WHERE);
  else if (role === "admin") filters.push({ userType: { in: ["admin", "superadmin"] } });
  else if (role !== "all") filters.push({ userType: role });
  if (q) {
    filters.push({
      OR: [
        { firstName: { contains: q, mode: "insensitive" } },
        { lastName: { contains: q, mode: "insensitive" } },
        { username: { contains: q, mode: "insensitive" } },
        { phone: { contains: q } },
        { email: { contains: q, mode: "insensitive" } },
        { designation: { contains: q, mode: "insensitive" } },
      ],
    });
  }

  const users = await prisma.user.findMany({
    where: { AND: filters },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      username: true,
      email: true,
      phone: true,
      userType: true,
      designation: true,
      status: true,
      subscriptionPlan: true,
      subscriptionExpiration: true,
      doctorChambers: { select: { chamber: { select: { name: true } } } },
      staffChambers: { select: { chamber: { select: { name: true } } } },
    },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="space-y-6">
      <div className="page-header flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="page-title">Team</h1>
          <p className="page-subtitle">
            {users.length} {users.length === 1 ? "person" : "people"}
            {role !== "all" && ` • ${ROLES.find((r) => r.key === role)?.label.toLowerCase()}`}
            {q && ` matching "${q}"`}
          </p>
        </div>
        <Link href="/dashboard/hrm/add" className="btn-primary btn-sm">
          <UserPlus size={14} />
          Add Member
        </Link>
      </div>

      <form method="get" action="/dashboard/hrm" className="card flex flex-wrap items-center gap-3">
        <input type="hidden" name="role" value={role} />
        <div className="flex flex-wrap gap-1.5">
          {ROLES.map((r) => {
            const href = `/dashboard/hrm?${new URLSearchParams({ ...(r.key !== "all" && { role: r.key }), ...(q && { q }) }).toString()}`;
            return (
              <Link
                key={r.key}
                href={href}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                  role === r.key
                    ? "border-primary-600 bg-primary-600 text-white"
                    : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
              >
                {r.label}
              </Link>
            );
          })}
        </div>
        <input name="q" defaultValue={q} className="form-input min-w-[12rem] flex-1" placeholder="Name, username, phone or designation" aria-label="Search the team" />
        <button type="submit" className="btn-secondary btn-sm">Search</button>
      </form>

      <div className="card p-0">
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>
                  Name
                </th>
                <th>
                  Username
                </th>
                <th>
                  Role
                </th>
                <th>
                  Designation
                </th>
                <th>
                  Chambers
                </th>
                <th>
                  Phone
                </th>
                <th>
                  Status
                </th>
                <th>
                  Actions
                </th>
              </tr>
            </thead>
            <PagedBody>
              {users.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">Nobody matches</td>
                </tr>
              )}
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="font-medium text-slate-800 dark:text-slate-100 whitespace-nowrap">
                    {u.firstName} {u.lastName}
                  </td>
                  <td className="font-mono text-[12px] text-slate-600 dark:text-slate-300">{u.username}</td>
                  <td>
                    <span className="badge badge-info capitalize">
                      {u.userType}
                    </span>
                  </td>
                  <td>{u.designation || "-"}</td>
                  <td className="text-xs text-slate-600 dark:text-slate-300">
                    {u.userType === "admin" || u.userType === "superadmin"
                      ? "All chambers"
                      : [...u.doctorChambers, ...u.staffChambers].map((l) => l.chamber.name).join(", ") || (
                          <span className="text-amber-600 dark:text-amber-400">None assigned</span>
                        )}
                  </td>
                  <td className="whitespace-nowrap">{u.phone || "-"}</td>
                  <td>
                    <span className={`badge capitalize ${u.status === "active" ? "badge-completed" : "badge-cancelled"}`}>
                      {u.status}
                    </span>
                  </td>
                  <td>
                    {/* A doctor edits the staff and supervisors of their chambers */}
                    {isAdmin || ["staff", "supervisor"].includes(u.userType) ? (
                      <Link
                        href={`/dashboard/hrm/edit/${u.id}`}
                        className="btn-secondary btn-sm"
                      >
                        Edit
                      </Link>
                    ) : (
                      <span className="text-xs text-slate-400">-</span>
                    )}
                  </td>
                </tr>
              ))}
            </PagedBody>
          </table>
        </div>
      </div>
    </div>
  );
}
