"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Shield, Plus, Building2, Users, Stethoscope, Save, X, UserPlus, Power, Download } from "lucide-react";
import { PASSWORD_RULE_TEXT } from "@/lib/password-policy";

import { STAGE_LABEL, FEATURES, type LicenseStage } from "@/lib/license-stage";
import { SupportOpen } from "@/components/support/support-open";
import { ClinicPeople } from "@/components/superadmin/clinic-people";
import { canUse } from "@/lib/platform-roles";
import { SubscriptionPanel, durationLabel, type PackageOption, type SubscriptionRow } from "@/components/superadmin/subscription-panel";

interface Clinic {
  id: number;
  clinicName: string;
  isActive: boolean;
  plan: string;
  startDate: string;
  expiryDate: string | null;
  maxUsers: number | null;
  maxChambers: number | null;
  maxPatients: number | null;
  allFeatures: boolean;
  features: string[];
  disabledMessage: string | null;
  status: LicenseStage;
  daysRemaining: number | null;
  chambers: number;
  patients: number;
  activeUsers: number;
  owed?: number;
  overdue?: number;
}

interface Admin {
  id: number;
  username: string;
  firstName: string;
  lastName: string;
  status: string;
  mustChangePassword: boolean;
  practicesAsDoctor: boolean;
  currentLogin?: string | null;
}

type ClinicDetail = Clinic & { admins: Admin[]; subscriptions: SubscriptionRow[]; billing?: { due: number; overdue: number; credit: number } };

const blankLogin = { username: "", firstName: "", lastName: "", email: "", phone: "", password: "", practicesAsDoctor: true };
const blankClinic = { clinicName: "", packageId: "", plan: "Custom", startDate: "", expiryDate: "", maxChambers: "", maxUsers: "", maxPatients: "" };

/** A stored date as YYYY-MM-DD in the browser's time zone, for date inputs. */
const dayOf = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-CA") : "");
const limitOf = (v: string) => (v.trim() === "" ? null : Number(v));

async function send(url: string, method: string, body: unknown) {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong");
  return data;
}

function StatusBadge({ clinic }: { clinic: Pick<Clinic, "status" | "daysRemaining"> }) {
  const st = STAGE_LABEL[clinic.status] ?? { label: clinic.status, badge: "badge badge-neutral" };
  return (
    <span className={`${st.badge} whitespace-nowrap`}>
      {st.label}
      {clinic.status === "expiring" && clinic.daysRemaining !== null && <> · {clinic.daysRemaining}d left</>}
    </span>
  );
}

function LoginFields({ value, onChange }: { value: typeof blankLogin; onChange: (v: typeof blankLogin) => void }) {
  const set = (k: keyof typeof blankLogin) => (e: React.ChangeEvent<HTMLInputElement>) => onChange({ ...value, [k]: e.target.value });
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div>
        <label className="form-label">Username</label>
        <input className="form-input" value={value.username} onChange={set("username")} autoComplete="off" required />
      </div>
      <div>
        <label className="form-label">Password</label>
        <input className="form-input" value={value.password} onChange={set("password")} autoComplete="new-password" required />
        <p className="text-xs text-slate-400 mt-1">{PASSWORD_RULE_TEXT} It works as given; they can change it later from their menu.</p>
      </div>
      <div>
        <label className="form-label">First name</label>
        <input className="form-input" value={value.firstName} onChange={set("firstName")} required />
      </div>
      <div>
        <label className="form-label">Last name</label>
        <input className="form-input" value={value.lastName} onChange={set("lastName")} required />
      </div>
      <div>
        <label className="form-label">Email (optional)</label>
        <input className="form-input" type="email" value={value.email} onChange={set("email")} />
      </div>
      <div>
        <label className="form-label">Phone (optional)</label>
        <input className="form-input" value={value.phone} onChange={set("phone")} />
      </div>
      <label className="md:col-span-2 flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          className="mt-0.5"
          checked={value.practicesAsDoctor}
          onChange={(e) => onChange({ ...value, practicesAsDoctor: e.target.checked })}
        />
        <span>
          Also a doctor
          <span className="block text-xs text-slate-400">
            Admin and Doctor: can be booked, writes prescriptions and is linked to each chamber they create. Untick for a manager who doesn&apos;t see patients.
          </span>
        </span>
      </label>
    </div>
  );
}

export default function SuperAdminPage() {
  const { data: session } = useSession();
  const router = useRouter();
  const user = session?.user as { userType?: string; platformRole?: string | null } | undefined;
  const may = (area: Parameters<typeof canUse>[1]) => canUse(user?.platformRole, area);

  const [clinics, setClinics] = useState<Clinic[] | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [creating, setCreating] = useState(false);
  const [newClinic, setNewClinic] = useState(blankClinic);
  const [newAdmin, setNewAdmin] = useState(blankLogin);
  const [selected, setSelected] = useState<ClinicDetail | null>(null);
  const [extraAdmin, setExtraAdmin] = useState<typeof blankLogin | null>(null);
  const [busy, setBusy] = useState(false);
  const [packages, setPackages] = useState<PackageOption[]>([]);
  const [search, setSearch] = useState("");
  const [stageFilter, setStageFilter] = useState("");
  const [customTerms, setCustomTerms] = useState(false);

  const load = useCallback(async () => {
    const [res, pk] = await Promise.all([fetch("/api/superadmin/licenses"), fetch("/api/superadmin/packages")]);
    if (res.ok) setClinics(await res.json());
    if (pk.ok) setPackages(await pk.json());
  }, []);

  useEffect(() => {
    if (!user) return;
    if (user.userType !== "superadmin") {
      router.push("/dashboard");
      return;
    }
    load();
    // Opened from the dashboard: ?open=<clinic>
    const openId = Number(new URLSearchParams(window.location.search).get("open"));
    if (openId) open(openId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, router, load]);

  const say = (ok: boolean, text: string) => {
    setNotice({ ok, text });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const open = async (id: number) => {
    setExtraAdmin(null);
    const res = await fetch(`/api/superadmin/licenses/${id}`);
    if (res.ok) setSelected(await res.json());
  };

  const createClinic = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { license, admin } = await send("/api/superadmin/licenses", "POST", {
        clinicName: newClinic.clinicName,
        ...(newClinic.packageId
          ? { packageId: Number(newClinic.packageId) }
          : {
              plan: newClinic.plan || "Custom",
              startDate: newClinic.startDate || undefined,
              expiryDate: newClinic.expiryDate || null,
              maxChambers: limitOf(newClinic.maxChambers),
              maxUsers: limitOf(newClinic.maxUsers),
              maxPatients: limitOf(newClinic.maxPatients),
            }),
        admin: newAdmin,
      });
      say(true, `${license.clinicName} created. Give ${admin.username} their username and password; they can change the password from their menu.`);
      setCreating(false);
      setNewClinic(blankClinic);
      setNewAdmin(blankLogin);
      await load();
    } catch (err) {
      say(false, (err as Error).message);
    }
    setBusy(false);
  };

  const saveClinic = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      await send(`/api/superadmin/licenses/${selected.id}`, "PATCH", {
        clinicName: selected.clinicName,
        plan: selected.plan,
        startDate: dayOf(selected.startDate),
        expiryDate: dayOf(selected.expiryDate) || null,
        maxChambers: selected.maxChambers,
        maxUsers: selected.maxUsers,
        maxPatients: selected.maxPatients,
        allFeatures: selected.allFeatures,
        features: selected.features,
        isActive: selected.isActive,
        disabledMessage: selected.disabledMessage,
      });
      say(true, `${selected.clinicName} saved.`);
      await Promise.all([load(), open(selected.id)]);
    } catch (err) {
      say(false, (err as Error).message);
    }
    setBusy(false);
  };

  const addAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !extraAdmin) return;
    setBusy(true);
    try {
      const admin = await send(`/api/superadmin/licenses/${selected.id}/admins`, "POST", extraAdmin);
      say(true, `Admin ${admin.username} added to ${selected.clinicName}. They can change the password from their menu.`);
      setExtraAdmin(null);
      await Promise.all([load(), open(selected.id)]);
    } catch (err) {
      say(false, (err as Error).message);
    }
    setBusy(false);
  };

  if (!clinics) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 border-[3px] border-slate-200 dark:border-slate-800 border-t-primary-600 rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="w-full space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-primary-600 rounded-lg flex items-center justify-center">
            <Shield size={20} className="text-white" />
          </div>
          <div>
            <h1 className="page-title">Super Admin Panel</h1>
            <p className="text-sm text-slate-400 dark:text-slate-400">Clinics, their plans and their access</p>
          </div>
        </div>
        {!creating && may("clinicsEdit") && (
          <button className="btn-primary" onClick={() => { setCreating(true); setSelected(null); setNotice(null); setNewClinic({ ...blankClinic, packageId: packages.find((p) => p.isActive) ? String(packages.find((p) => p.isActive)!.id) : "" }); }}>
            <Plus size={15} /> New clinic
          </button>
        )}
      </div>

      {notice && (
        <div className={`px-4 py-3 rounded-lg text-sm border ${notice.ok
          ? "bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-slate-800"
          : "bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-300 border-red-200 dark:border-slate-800"}`}>
          {notice.text}
        </div>
      )}

      {creating && (
        <form onSubmit={createClinic} className="card space-y-5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">New clinic</h3>
            <button type="button" className="text-slate-400 hover:text-slate-600" onClick={() => setCreating(false)} aria-label="Close">
              <X size={16} />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="form-label">Clinic name</label>
              <input className="form-input" value={newClinic.clinicName} onChange={(e) => setNewClinic({ ...newClinic, clinicName: e.target.value })} required />
            </div>
            <div>
              <label className="form-label">Package</label>
              <select className="form-input" value={newClinic.packageId} onChange={(e) => setNewClinic({ ...newClinic, packageId: e.target.value })}>
                {packages.filter((p) => p.isActive).map((p) => (
                  <option key={p.id} value={p.id}>{p.name} · {durationLabel(p)}</option>
                ))}
                <option value="">Custom terms...</option>
              </select>
            </div>
          </div>
          {newClinic.packageId ? (
            <p className="text-xs text-slate-400">Starts today, with the package&apos;s limits and features. You can renew or change it later.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="form-label">Plan name</label>
                <input className="form-input" value={newClinic.plan} onChange={(e) => setNewClinic({ ...newClinic, plan: e.target.value })} />
              </div>
              <div>
                <label className="form-label">Start date</label>
                <input type="date" className="form-input" value={newClinic.startDate} onChange={(e) => setNewClinic({ ...newClinic, startDate: e.target.value })} />
              </div>
              <div>
                <label className="form-label">Expiry date (empty = never)</label>
                <input type="date" className="form-input" value={newClinic.expiryDate} onChange={(e) => setNewClinic({ ...newClinic, expiryDate: e.target.value })} />
              </div>
              <div>
                <label className="form-label">Max chambers</label>
                <input type="number" min="1" className="form-input" placeholder="No limit" value={newClinic.maxChambers} onChange={(e) => setNewClinic({ ...newClinic, maxChambers: e.target.value })} />
              </div>
              <div>
                <label className="form-label">Max users</label>
                <input type="number" min="1" className="form-input" placeholder="No limit" value={newClinic.maxUsers} onChange={(e) => setNewClinic({ ...newClinic, maxUsers: e.target.value })} />
              </div>
              <div>
                <label className="form-label">Max patients</label>
                <input type="number" min="1" className="form-input" placeholder="No limit" value={newClinic.maxPatients} onChange={(e) => setNewClinic({ ...newClinic, maxPatients: e.target.value })} />
              </div>
            </div>
          )}
          <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-3">
            <h4 className="text-sm font-medium text-slate-700 dark:text-slate-200">Owner&apos;s admin login</h4>
            <p className="text-xs text-slate-400">The owner creates the clinic&apos;s chambers, doctors and staff from this login.</p>
            <LoginFields value={newAdmin} onChange={setNewAdmin} />
          </div>
          <div className="flex justify-end">
            <button type="submit" className="btn-primary" disabled={busy}>
              <Save size={15} /> {busy ? "Creating..." : "Create clinic"}
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap gap-2">
        <input className="form-input max-w-xs" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search clinics" aria-label="Search clinics" />
        <select className="form-input w-auto" value={stageFilter} onChange={(e) => setStageFilter(e.target.value)} aria-label="Filter by status">
          <option value="">All statuses</option>
          {Object.entries(STAGE_LABEL).map(([k, v]) => (
            <option key={k} value={k}>{v.label} ({clinics.filter((c) => c.status === k).length})</option>
          ))}
        </select>
      </div>

      <div className="card p-0 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-slate-400 border-b border-slate-100 dark:border-slate-800">
              <th className="px-4 py-3">Clinic</th>
              <th className="px-4 py-3">Package</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Expires</th>
              <th className="px-4 py-3">Chambers</th>
              <th className="px-4 py-3">Active users</th>
              <th className="px-4 py-3">Patients</th>
              <th className="px-4 py-3 text-right">Owes</th>
            </tr>
          </thead>
          <tbody>
            {clinics.length === 0 && (
              <tr><td colSpan={8} className="px-4 py-8 text-center text-slate-400">No clinics yet.</td></tr>
            )}
            {clinics
              .filter((c) => (!stageFilter || c.status === stageFilter) && (!search.trim() || c.clinicName.toLowerCase().includes(search.trim().toLowerCase()) || String(c.id) === search.trim()))
              .map((c) => (
              <tr
                key={c.id}
                onClick={() => { setCreating(false); open(c.id); }}
                className={`border-b border-slate-50 dark:border-slate-900 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-900 ${selected?.id === c.id ? "bg-slate-50 dark:bg-slate-900" : ""}`}
              >
                <td className="px-4 py-3">
                  <div className="font-medium text-slate-800 dark:text-slate-100">{c.clinicName}</div>
                  <div className="text-xs text-slate-400">License #{c.id}</div>
                </td>
                <td className="px-4 py-3">{c.plan}</td>
                <td className="px-4 py-3"><StatusBadge clinic={c} /></td>
                <td className="px-4 py-3">{c.expiryDate ? new Date(c.expiryDate).toLocaleDateString() : "Never"}</td>
                <td className="px-4 py-3">{c.chambers}{c.maxChambers ? ` / ${c.maxChambers}` : ""}</td>
                <td className="px-4 py-3">{c.activeUsers}{c.maxUsers ? ` / ${c.maxUsers}` : ""}</td>
                <td className="px-4 py-3">{c.patients}{c.maxPatients ? ` / ${c.maxPatients}` : ""}</td>
                <td className={`px-4 py-3 text-right ${c.overdue ? "font-medium text-red-600" : c.owed ? "" : "text-slate-400"}`}>{c.owed ? `৳${c.owed.toLocaleString("en-IN")}` : "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selected && (
        <div className="card space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Building2 size={16} className="text-slate-400" />
              <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">{selected.clinicName}</h3>
              <StatusBadge clinic={selected} />
            </div>
            <button className="text-slate-400 hover:text-slate-600" onClick={() => setSelected(null)} aria-label="Close">
              <X size={16} />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-lg bg-slate-50 dark:bg-slate-900 p-3">
              <Building2 size={14} className="mx-auto text-slate-400" />
              <div className="text-lg font-semibold">{selected.chambers}{selected.maxChambers ? ` / ${selected.maxChambers}` : ""}</div>
              <div className="text-xs text-slate-400">Chambers</div>
            </div>
            <div className="rounded-lg bg-slate-50 dark:bg-slate-900 p-3">
              <Users size={14} className="mx-auto text-slate-400" />
              <div className="text-lg font-semibold">{selected.activeUsers}{selected.maxUsers ? ` / ${selected.maxUsers}` : ""}</div>
              <div className="text-xs text-slate-400">Active users</div>
            </div>
            <div className="rounded-lg bg-slate-50 dark:bg-slate-900 p-3">
              <Stethoscope size={14} className="mx-auto text-slate-400" />
              <div className="text-lg font-semibold">{selected.patients}{selected.maxPatients ? ` / ${selected.maxPatients}` : ""}</div>
              <div className="text-xs text-slate-400">Patients</div>
            </div>
          </div>

          {may("support") && <SupportOpen clinicId={selected.id} clinicName={selected.clinicName} />}

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-800">
            <span>
              Billing:{" "}
              {selected.billing && selected.billing.due > 0 ? (
                <strong className={selected.billing.overdue > 0 ? "text-red-600" : ""}>
                  owes ৳{selected.billing.due.toLocaleString("en-IN")}
                  {selected.billing.overdue > 0 && ` (৳${selected.billing.overdue.toLocaleString("en-IN")} overdue)`}
                </strong>
              ) : (
                <span className="text-slate-500">nothing owed</span>
              )}
              {selected.billing && selected.billing.credit > 0 && <span className="text-slate-500"> · credit ৳{selected.billing.credit.toLocaleString("en-IN")}</span>}
            </span>
            {may("billing") && <a href={`/superadmin/billing?clinic=${selected.id}`} className="btn-secondary btn-sm">Invoices and payments</a>}
          </div>

          <ClinicPeople clinicId={selected.id} canManageUsers={may("clinicUsers")} canNote={may("notes")} />

          {may("packages") && <SubscriptionPanel
            clinicId={selected.id}
            expiryDate={selected.expiryDate}
            packages={packages}
            history={selected.subscriptions}
            usage={{ chambers: selected.chambers, users: selected.activeUsers, patients: selected.patients }}
            onDone={async (msg) => {
              say(true, msg);
              await Promise.all([load(), open(selected.id)]);
            }}
          />}

          <div className="border-t border-slate-100 dark:border-slate-800 pt-4">
            <label className="form-label">Clinic name</label>
            <input className="form-input" value={selected.clinicName} onChange={(e) => setSelected({ ...selected, clinicName: e.target.value })} />
          </div>

          <div>
            <button type="button" className="text-sm text-primary-700 hover:underline dark:text-primary-300" onClick={() => setCustomTerms(!customTerms)}>
              {customTerms ? "Hide custom terms" : "Custom terms (change dates, limits or features by hand)"}
            </button>
          </div>
          {customTerms && (
            <div className="space-y-3 rounded-lg border border-slate-200 p-4 dark:border-slate-800">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="form-label">Plan name</label>
                  <input className="form-input" value={selected.plan} onChange={(e) => setSelected({ ...selected, plan: e.target.value })} />
                </div>
                <div>
                  <label className="form-label">Start date</label>
                  <input type="date" className="form-input" value={dayOf(selected.startDate)} onChange={(e) => e.target.value && setSelected({ ...selected, startDate: `${e.target.value}T00:00:00` })} />
                </div>
                <div>
                  <label className="form-label">End date (empty = never)</label>
                  <input type="date" className="form-input" value={dayOf(selected.expiryDate)} onChange={(e) => setSelected({ ...selected, expiryDate: e.target.value ? `${e.target.value}T23:59:59` : null })} />
                </div>
                <div>
                  <label className="form-label">Max chambers</label>
                  <input type="number" min="1" className="form-input" placeholder="No limit" value={selected.maxChambers ?? ""} onChange={(e) => setSelected({ ...selected, maxChambers: limitOf(e.target.value) })} />
                </div>
                <div>
                  <label className="form-label">Max active users</label>
                  <input type="number" min="1" className="form-input" placeholder="No limit" value={selected.maxUsers ?? ""} onChange={(e) => setSelected({ ...selected, maxUsers: limitOf(e.target.value) })} />
                </div>
                <div>
                  <label className="form-label">Max patients</label>
                  <input type="number" min="1" className="form-input" placeholder="No limit" value={selected.maxPatients ?? ""} onChange={(e) => setSelected({ ...selected, maxPatients: limitOf(e.target.value) })} />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={selected.allFeatures} onChange={(e) => setSelected({ ...selected, allFeatures: e.target.checked })} /> All features
              </label>
              {!selected.allFeatures && (
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {FEATURES.map((f) => (
                    <label key={f.key} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={selected.features.includes(f.key)}
                        onChange={(e) => setSelected({ ...selected, features: e.target.checked ? [...selected.features, f.key] : selected.features.filter((x) => x !== f.key) })}
                      />
                      {f.label}
                    </label>
                  ))}
                </div>
              )}
              <p className="text-xs text-slate-400">Changes here are not recorded as a package sale. Lowering a limit removes nothing; it only stops new ones.</p>
            </div>
          )}

          <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-3">
            <label className="flex items-start gap-3 cursor-pointer p-3 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-900">
              <input type="checkbox" className="rounded mt-0.5" checked={selected.isActive} onChange={(e) => setSelected({ ...selected, isActive: e.target.checked })} />
              <div>
                <span className="text-sm font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <Power size={13} /> Clinic enabled
                </span>
                <span className="text-xs text-slate-400 block mt-0.5">
                  Untick to suspend: every login of this clinic is signed out and blocked, and its shared prescription links stop working. Nothing is deleted.
                </span>
              </div>
            </label>
            {!selected.isActive && (
              <div>
                <label className="form-label">Message shown to the clinic&apos;s users</label>
                <textarea className="form-input" rows={2} value={selected.disabledMessage ?? ""} onChange={(e) => setSelected({ ...selected, disabledMessage: e.target.value })} placeholder="Your account has been suspended. Please contact us." />
              </div>
            )}
          </div>

          {may("clinicsEdit") && <div className="flex justify-between gap-2">
            <a className="btn-secondary" href={`/api/superadmin/licenses/${selected.id}/export`} download title="All of this clinic's records as one JSON file, without passwords">
              <Download size={15} /> Download data
            </a>
            <button className="btn-primary" onClick={saveClinic} disabled={busy}>
              <Save size={15} /> {busy ? "Saving..." : "Save clinic"}
            </button>
          </div>}

          <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-medium text-slate-700 dark:text-slate-200">Admin logins</h4>
              {!extraAdmin && (
                <button className="btn-secondary text-sm" onClick={() => setExtraAdmin(blankLogin)}>
                  <UserPlus size={14} /> Add admin
                </button>
              )}
            </div>
            {selected.admins.length === 0 && <p className="text-sm text-amber-600">This clinic has no admin login. Add one so it can manage its chambers and users.</p>}
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {selected.admins.map((a) => (
                <li key={a.id} className="py-2 flex items-center justify-between">
                  <span>{a.firstName} {a.lastName} <span className="text-slate-400">({a.username})</span> <span className="text-xs text-slate-500">{a.practicesAsDoctor ? "Admin, Doctor" : "Admin"}</span></span>
                  <span className="text-xs text-slate-400">
                    {a.status !== "active" ? "Turned off" : !a.currentLogin ? "Hasn't signed in yet" : "Active"}
                  </span>
                </li>
              ))}
            </ul>
            {extraAdmin && (
              <form onSubmit={addAdmin} className="space-y-3 rounded-lg border border-slate-200 dark:border-slate-800 p-4">
                <LoginFields value={extraAdmin} onChange={setExtraAdmin} />
                <div className="flex justify-end gap-2">
                  <button type="button" className="btn-secondary" onClick={() => setExtraAdmin(null)}>Cancel</button>
                  <button type="submit" className="btn-primary" disabled={busy}>
                    <UserPlus size={14} /> {busy ? "Adding..." : "Add admin"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
