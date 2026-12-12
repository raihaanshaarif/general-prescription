"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { UserPlus } from "lucide-react";
import { ChamberPicker, CHAMBER_HINTS } from "@/components/chamber-picker";

export default function AddStaffPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [role, setRole] = useState("staff");
  const { data: session } = useSession();
  const isAdmin = ["admin", "superadmin"].includes((session?.user as any)?.userType);
  const [chamberIds, setChamberIds] = useState<number[]>([]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    const formData = new FormData(e.currentTarget);
    const data = {
      username: formData.get("username"),
      password: formData.get("password"),
      firstName: formData.get("firstName"),
      lastName: formData.get("lastName"),
      email: formData.get("email"),
      phone: formData.get("phone"),
      userType: formData.get("userType"),
      designation: formData.get("designation"),
      ...(role === "doctor" && {
        consultationFee: formData.get("consultationFee") || 0,
        followUpFee: formData.get("followUpFee") || 0,
        reportFee: formData.get("reportFee") || 0,
      }),
      chamberIds,
    };

    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to add staff");
      }

      router.push("/dashboard/hrm");
      router.refresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 bg-primary-600 rounded-lg flex items-center justify-center">
          <UserPlus size={20} className="text-white" />
        </div>
        <h1 className="page-title">Add Team Member</h1>
      </div>

      {error && (
        <div className="bg-red-50 dark:bg-red-950 border border-red-200 dark:border-slate-800 text-red-700 dark:text-red-300 px-4 py-3 rounded-lg mb-4">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="card space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="form-label">
              First Name <span className="text-red-500">*</span>
            </label>
            <input name="firstName" type="text" className="form-input" required />
          </div>
          <div>
            <label className="form-label">
              Last Name <span className="text-red-500">*</span>
            </label>
            <input name="lastName" type="text" className="form-input" required />
          </div>
          <div>
            <label className="form-label">
              Username <span className="text-red-500">*</span>
            </label>
            <input name="username" type="text" className="form-input" required />
          </div>
          <div>
            <label className="form-label">
              Password <span className="text-red-500">*</span>
            </label>
            <input name="password" type="password" className="form-input" required minLength={8} autoComplete="new-password" />
            <p className="form-hint">At least 8 characters, with a letter and a number. They will be asked to choose their own at first login.</p>
          </div>
          <div>
            <label className="form-label">Email</label>
            <input name="email" type="email" className="form-input" />
          </div>
          <div>
            <label className="form-label">Phone</label>
            <input name="phone" type="tel" className="form-input" />
          </div>
          <div>
            <label className="form-label">Role</label>
            <select name="userType" className="form-input" value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="staff">Staff</option>
              {isAdmin && <option value="doctor">Doctor</option>}
              <option value="supervisor">Supervisor</option>
            </select>
          </div>
          <div>
            <label className="form-label">Designation</label>
            <input name="designation" type="text" className="form-input" />
          </div>
          {role === "doctor" && (
            <div className="md:col-span-2">
              <label className="form-label">Visit fees (৳)</label>
              <div className="grid grid-cols-3 gap-3">
                <input name="consultationFee" type="number" min={0} className="form-input" placeholder="New visit" aria-label="New visit fee" />
                <input name="followUpFee" type="number" min={0} className="form-input" placeholder="Follow-up" aria-label="Follow-up fee" />
                <input name="reportFee" type="number" min={0} className="form-input" placeholder="Report showing" aria-label="Report showing fee" />
              </div>
              <p className="text-[11px] text-slate-400 mt-1">Each booking gets a consultation bill for its visit type. Leave 0 for no bill.</p>
            </div>
          )}
          <div className="md:col-span-2">
            <ChamberPicker value={chamberIds} onChange={setChamberIds} hint={CHAMBER_HINTS[role]} />
          </div>
        </div>

        <div className="flex gap-3 pt-4">
          <button
            type="submit"
            disabled={loading}
            className="btn-primary disabled:opacity-50"
          >
            {loading ? "Saving..." : "Add Member"}
          </button>
          <button
            type="button"
            onClick={() => router.back()}
            className="btn-secondary"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
