"use client";

import { Fragment, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { ScrollText } from "lucide-react";

type Session = { id: number; superAdmin: string; clinicName: string; canWrite: boolean; reason: string | null; startedAt: string; endsAt: string; endedAt: string | null };
type Line = { id: number; superAdmin: string; clinicName: string; sessionId: number | null; action: string; detail: string | null; patientId: number | null; ip: string | null; createdAt: string };

const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** What super admins did inside clinics. Only super admins see this; clinics never do. */
export default function SupportLogPage() {
  const { data: session } = useSession();
  const router = useRouter();
  const user = session?.user as { userType?: string } | undefined;
  const [data, setData] = useState<{ sessions: Session[]; lines: Line[] } | null>(null);
  const [open, setOpen] = useState<number | null>(null);

  useEffect(() => {
    if (!user) return;
    if (user.userType !== "superadmin") return router.push("/dashboard");
    fetch("/api/superadmin/support").then(async (r) => r.ok && setData(await r.json()));
  }, [user, router]);

  if (!data) return <div className="py-20 text-center text-slate-400">Loading...</div>;
  const linesOf = (id: number) => data.lines.filter((l) => l.sessionId === id);

  return (
    <div className="w-full space-y-6">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-600">
          <ScrollText size={20} className="text-white" />
        </div>
        <div>
          <h1 className="page-title">Support log</h1>
          <p className="text-sm text-slate-400">Every time a super admin opened a clinic, and what they looked at and changed. Never shown to clinics.</p>
        </div>
      </div>

      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400 dark:border-slate-800">
              <th className="px-4 py-3">Started</th>
              <th className="px-4 py-3">Clinic</th>
              <th className="px-4 py-3">By</th>
              <th className="px-4 py-3">Mode</th>
              <th className="px-4 py-3">Reason</th>
              <th className="px-4 py-3 text-right">Activity</th>
            </tr>
          </thead>
          <tbody>
            {data.sessions.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">No support sessions yet.</td></tr>}
            {data.sessions.map((s) => (
              <Fragment key={s.id}>
                <tr className="cursor-pointer border-b border-slate-50 hover:bg-slate-50 dark:border-slate-900 dark:hover:bg-slate-900" onClick={() => setOpen(open === s.id ? null : s.id)}>
                  <td className="whitespace-nowrap px-4 py-3">{when(s.startedAt)}<div className="text-[11px] text-slate-400">{s.endedAt ? `closed ${when(s.endedAt)}` : new Date(s.endsAt) > new Date() ? "open" : "timed out"}</div></td>
                  <td className="px-4 py-3">{s.clinicName}</td>
                  <td className="px-4 py-3">{s.superAdmin}</td>
                  <td className="px-4 py-3">{s.canWrite ? <span className="badge badge-danger">Changes allowed</span> : <span className="badge badge-neutral">View only</span>}</td>
                  <td className="px-4 py-3 text-[12px] text-slate-600 dark:text-slate-300">{s.reason ?? ""}</td>
                  <td className="px-4 py-3 text-right">{linesOf(s.id).length}</td>
                </tr>
                {open === s.id && (
                  <tr className="bg-slate-50 dark:bg-slate-900">
                    <td colSpan={6} className="px-6 py-3">
                      <ol className="space-y-1 text-[12px]">
                        {linesOf(s.id).map((l) => (
                          <li key={l.id} className="flex gap-3">
                            <span className="w-36 shrink-0 text-slate-500">{when(l.createdAt)}</span>
                            <span className="flex-1">
                              {l.action}
                              {l.patientId && <span className="text-slate-500"> · patient #{l.patientId}</span>}
                              {l.detail && <span className="text-slate-500"> · {l.detail}</span>}
                            </span>
                            {l.ip && <span className="text-slate-400">{l.ip}</span>}
                          </li>
                        ))}
                      </ol>
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
