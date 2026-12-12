"use client";

import { useState, useEffect } from "react";
import { useRouter, useParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { UserCog, Save } from "lucide-react";
import { ChamberPicker, CHAMBER_HINTS } from "@/components/chamber-picker";

export default function EditStaffPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;
  const { data: session } = useSession();
  // A doctor edits staff and supervisors only; roles above that are for an admin
  const isAdmin = ["admin", "superadmin"].includes((session?.user as any)?.userType);

  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [error, setError] = useState("");
  const [chamberIds, setChamberIds] = useState<number[]>([]);
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    userType: "doctor",
    designation: "",
    status: "active",
    newPassword: "",
    practicesAsDoctor: false,
    consultationFee: "0",
    followUpFee: "0",
    reportFee: "0",
  });

  useEffect(() => {
    fetch(`/api/users/${id}`)
      .then((r) => r.json())
      .then((data) => {
        setForm({
          firstName: data.firstName || "",
          lastName: data.lastName || "",
          email: data.email || "",
          phone: data.phone || "",
          userType: data.userType || "doctor",
          designation: data.designation || "",
          status: data.status || "active",
          newPassword: "",
          practicesAsDoctor: !!data.practicesAsDoctor,
          consultationFee: String(Number(data.consultationFee ?? 0)),
          followUpFee: String(Number(data.followUpFee ?? 0)),
          reportFee: String(Number(data.reportFee ?? 0)),
        });
        setChamberIds(Array.isArray(data.chamberIds) ? data.chamberIds : []);
        setFetching(false);
      })
      .catch(() => setFetching(false));
  }, [id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const res = await fetch(`/api/users/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, chamberIds }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to update");
      }

      router.push("/dashboard/settings/users");
      router.refresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (fetching) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 border-[3px] border-slate-200 dark:border-slate-800 border-t-primary-600 rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 bg-primary-600 rounded-lg flex items-center justify-center">
          <UserCog size={20} className="text-white" />
        </div>
        <h1 className="page-title">Edit Doctor / Staff</h1>
      </div>

      {error && (
        <div className="bg-red-50 dark:bg-red-950 border border-red-200 dark:border-slate-800 text-red-700 dark:text-red-300 px-4 py-3 rounded-lg text-sm">{error}</div>
      )}

      <form onSubmit={handleSubmit} className="card space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="form-label">First Name</label>
            <input
              type="text"
              value={form.firstName}
              onChange={(e) => setForm({ ...form, firstName: e.target.value })}
              className="form-input"
              required
            />
          </div>
          <div>
            <label className="form-label">Last Name</label>
            <input
              type="text"
              value={form.lastName}
              onChange={(e) => setForm({ ...form, lastName: e.target.value })}
              className="form-input"
              required
            />
          </div>
          <div>
            <label className="form-label">Email</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="form-input"
            />
          </div>
          <div>
            <label className="form-label">Phone</label>
            <input
              type="tel"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="form-input"
            />
          </div>
          <div>
            <label className="form-label">Role</label>
            <select
              value={form.userType}
              onChange={(e) => setForm({ ...form, userType: e.target.value })}
              className="form-input"
            >
              {form.userType === "admin" && <option value="admin">Admin</option>}
              {(isAdmin || form.userType === "doctor") && <option value="doctor">Doctor</option>}
              <option value="staff">Staff</option>
              <option value="supervisor">Supervisor</option>
            </select>
          </div>
          <div>
            <label className="form-label">Designation</label>
            <input
              type="text"
              value={form.designation}
              onChange={(e) => setForm({ ...form, designation: e.target.value })}
              className="form-input"
            />
          </div>
          {isAdmin && (form.userType === "doctor" || form.practicesAsDoctor) && (
            <div className="md:col-span-2">
              <label className="form-label">Visit fees (৳)</label>
              <div className="grid grid-cols-3 gap-3">
                {([
                  ["consultationFee", "New visit"],
                  ["followUpFee", "Follow-up"],
                  ["reportFee", "Report showing"],
                ] as const).map(([key, label]) => (
                  <label key={key} className="text-xs text-slate-500">
                    {label}
                    <input
                      type="number"
                      min={0}
                      value={form[key]}
                      onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                      className="form-input mt-1"
                    />
                  </label>
                ))}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">Each booking gets a consultation bill for its visit type. Leave 0 for no bill. A new fee applies to bookings made after saving.</p>
            </div>
          )}
          <div>
            <label className="form-label">Status</label>
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              className="form-input"
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
          <div>
            <label className="form-label">New Password</label>
            <input
              type="password"
              value={form.newPassword}
              onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
              className="form-input"
              placeholder="Leave blank to keep current"
            />
            <p className="text-[11px] text-slate-400 dark:text-slate-400 mt-1">Only fill if you want to change the password. At least 8 characters with a letter and a number; they will choose their own at next login.</p>
          </div>
          {form.userType === "admin" && isAdmin && (
            <div className="md:col-span-2">
              <label className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={form.practicesAsDoctor}
                  onChange={(e) => setForm({ ...form, practicesAsDoctor: e.target.checked })}
                />
                <span>
                  Also sees patients as a doctor
                  <span className="block text-[11px] text-slate-400">
                    Appointments can be booked with this admin, and they get their own prescription print layout for each chamber ticked below.
                  </span>
                </span>
              </label>
            </div>
          )}
          {(form.userType !== "admin" || form.practicesAsDoctor) && (
            <div className="md:col-span-2">
              <ChamberPicker value={chamberIds} onChange={setChamberIds} hint={CHAMBER_HINTS[form.practicesAsDoctor ? "doctor" : form.userType]} />
            </div>
          )}
        </div>

        <div className="flex gap-3 pt-2">
          <button type="submit" disabled={loading} className="btn-primary">
            <Save size={15} />
            {loading ? "Saving..." : "Save Changes"}
          </button>
          <button type="button" onClick={() => router.back()} className="btn-secondary">
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
