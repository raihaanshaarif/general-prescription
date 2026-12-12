"use client";

import { DrugProfileEditor, type DrugProfile } from "@/components/prescription/drug-profile";
import { useState, useEffect } from "react";
import { PhoneMatches } from "@/components/patients/phone-matches";
import { useRouter, useParams } from "next/navigation";
import { User, Save } from "lucide-react";

export default function EditPatientPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;

  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [error, setError] = useState("");
  // Name and phone as saved, and whether the edited ones now match another patient
  const [saved, setSaved] = useState({ name: "", phone: "" });
  const [twin, setTwin] = useState(false);
  const [form, setForm] = useState({
    name: "",
    phone: "",
    email: "",
    gender: "",
    age: "",
    dob: "",
    bloodGroup: "",
    address: "",
    occupation: "",
  });

  useEffect(() => {
    fetch(`/api/patients/${id}`)
      .then((r) => r.json())
      .then((data) => {
        setForm({
          name: data.name || "",
          phone: data.phone || "",
          email: data.email || "",
          gender: data.gender || "",
          age: data.age ? String(data.age) : "",
          dob: data.dob ? data.dob.split("T")[0] : "",
          bloodGroup: data.bloodGroup || "",
          address: data.address || "",
          occupation: data.occupation || "",
        });
        setSaved({ name: data.name || "", phone: data.phone || "" });
        setDrugs({ currentMedicines: data.currentMedicines ?? [], drugAllergies: data.drugAllergies ?? [], pregnancyStatus: data.pregnancyStatus ?? null, pregnancyNotedAt: data.pregnancyNotedAt ?? null });
        setFetching(false);
      });
  }, [id]);

  // Saved by itself, apart from the form below
  const [drugs, setDrugs] = useState<DrugProfile>({ currentMedicines: [], drugAllergies: [] });

  // Only a changed name or phone is checked against other patients
  const changedIdentity = form.name.trim() !== saved.name.trim() || form.phone.trim() !== saved.phone.trim();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const res = await fetch(`/api/patients/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          age: form.age ? parseInt(form.age) : null,
          dob: form.dob || null,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to update");
      }

      router.push(`/dashboard/patients/${id}`);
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
          <User size={20} className="text-white" />
        </div>
        <h1 className="page-title">Edit Patient</h1>
      </div>

      {error && (
        <div className="bg-red-50 dark:bg-red-950 border border-red-200 dark:border-slate-800 text-red-700 dark:text-red-300 px-4 py-3 rounded-lg text-sm">{error}</div>
      )}

      <form onSubmit={handleSubmit} className="card space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="form-label">Full Name <span className="text-red-500">*</span></label>
            <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="form-input" required />
          </div>
          <div>
            <label className="form-label">Phone</label>
            <input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="form-input" />
          </div>
          {changedIdentity && (
            <div className="md:col-span-2">
              <PhoneMatches phone={form.phone} name={form.name} excludeId={Number(id)} onBlocked={setTwin} />
            </div>
          )}
          <div>
            <label className="form-label">Email</label>
            <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="form-input" />
          </div>
          <div>
            <label className="form-label">Gender</label>
            <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })} className="form-input">
              <option value="">Select</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Other">Other</option>
            </select>
          </div>
          <div>
            <label className="form-label">Age / Date of Birth</label>
            <div className="flex gap-2">
              <input type="number" min="0" max="150" value={form.age} onChange={(e) => setForm({ ...form, age: e.target.value })} className="form-input w-24" placeholder="Age" />
              <span className="flex items-center text-xs text-slate-400 dark:text-slate-400">or</span>
              <input type="date" value={form.dob} onChange={(e) => setForm({ ...form, dob: e.target.value })} className="form-input flex-1" />
            </div>
          </div>
          <div>
            <label className="form-label">Blood Group</label>
            <select value={form.bloodGroup} onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })} className="form-input">
              <option value="">Select</option>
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
            <input type="text" value={form.occupation} onChange={(e) => setForm({ ...form, occupation: e.target.value })} className="form-input" />
          </div>
        </div>
        <div>
          <label className="form-label">Address</label>
          <textarea value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="form-input" rows={3} />
        </div>

        <div className="flex gap-3 pt-2">
          <button type="submit" disabled={loading || (changedIdentity && twin)} className="btn-primary">
            <Save size={15} />
            {loading ? "Saving..." : "Save Changes"}
          </button>
          <button type="button" onClick={() => router.back()} className="btn-secondary">Cancel</button>
        </div>
      </form>

      <div className="card mt-4 space-y-3">
        <div>
          <h2 className="card-title">Medicines, allergies and pregnancy</h2>
          <p className="card-subtitle">Every new prescription for this patient is checked against these. Each change is saved at once.</p>
        </div>
        <DrugProfileEditor patientId={Number(id)} gender={form.gender} profile={drugs} onChange={setDrugs} />
      </div>
    </div>
  );
}
