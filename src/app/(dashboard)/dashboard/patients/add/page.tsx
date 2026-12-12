"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { UserPlus } from "lucide-react";
import { PhoneMatches } from "@/components/patients/phone-matches";

export default function AddPatientPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  // For the warning about patients who already have this phone number
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [duplicate, setDuplicate] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    const formData = new FormData(e.currentTarget);
    const data = {
      name: formData.get("name") as string,
      phone: formData.get("phone") as string,
      email: formData.get("email") as string,
      gender: formData.get("gender") as string,
      age: formData.get("age") as string,
      dob: formData.get("dob") as string,
      bloodGroup: formData.get("bloodGroup") as string,
      address: formData.get("address") as string,
      occupation: formData.get("occupation") as string,
    };

    try {
      const res = await fetch("/api/patients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to add patient");
      }

      router.push("/dashboard/patients");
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
        <h1 className="page-title">Add New Patient</h1>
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
              Full Name <span className="text-red-500">*</span>
            </label>
            <input
              name="name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="form-input"
              placeholder="Enter patient name"
              required
            />
          </div>
          <div>
            <label className="form-label">Phone</label>
            <input
              name="phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="form-input"
              placeholder="Enter phone number"
            />
          </div>
          <div>
            <label className="form-label">Email</label>
            <input
              name="email"
              type="email"
              className="form-input"
              placeholder="Enter email"
            />
          </div>
          <div>
            <label className="form-label">Gender</label>
            <select name="gender" className="form-input">
              <option value="">Select Gender</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Other">Other</option>
            </select>
          </div>
          <div>
            <label className="form-label">Age / Date of Birth</label>
            <div className="flex gap-2">
              <input
                name="age"
                type="number"
                min="0"
                max="150"
                className="form-input w-24"
                placeholder="Age"
              />
              <span className="flex items-center text-xs text-slate-400 dark:text-slate-400">or</span>
              <input name="dob" type="date" className="form-input flex-1" />
            </div>
            <p className="text-[11px] text-slate-400 dark:text-slate-400 mt-1">Enter age in years or select date of birth</p>
          </div>
          <div>
            <label className="form-label">Blood Group</label>
            <select name="bloodGroup" className="form-input">
              <option value="">Select Blood Group</option>
              <option value="A+">A+</option>
              <option value="A-">A-</option>
              <option value="B+">B+</option>
              <option value="B-">B-</option>
              <option value="AB+">AB+</option>
              <option value="AB-">AB-</option>
              <option value="O+">O+</option>
              <option value="O-">O-</option>
            </select>
          </div>
          <div>
            <label className="form-label">Occupation</label>
            <input
              name="occupation"
              type="text"
              className="form-input"
              placeholder="Enter occupation"
            />
          </div>
        </div>

        <PhoneMatches phone={phone} name={name} onBlocked={setDuplicate} />

        <div>
          <label className="form-label">Address</label>
          <textarea
            name="address"
            className="form-input"
            rows={3}
            placeholder="Enter address"
          />
        </div>

        <div className="flex gap-3 pt-4">
          <button
            type="submit"
            disabled={loading || duplicate}
            className="btn-primary disabled:opacity-50"
          >
            {loading ? "Saving..." : "Add Patient"}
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
