"use client";
import Link from "next/link";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, Save } from "lucide-react";
import { RichTextEditor } from "@/components/rich-text-editor";

interface Doctor {
  id: number;
  firstName: string;
  lastName: string;
  designation: string | null;
}

export default function AddChamberPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [selectedDoctorIds, setSelectedDoctorIds] = useState<number[]>([]);

  const [form, setForm] = useState({
    name: "",
    address: "",
    phone: "",
    printHeaderLeft: "",
    printHeaderRight: "",
    printFooter: "",
    printHeaderDisabled: false,
    printHeaderHeight: 120,
    isDefault: false,
  });

  useEffect(() => {
    fetch("/api/users?type=doctor")
      .then((r) => r.json())
      .then(setDoctors);
  }, []);

  const toggleDoctor = (id: number) => {
    setSelectedDoctorIds((prev) =>
      prev.includes(id) ? prev.filter((d) => d !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setError("Chamber name is required");
      return;
    }
    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/chambers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to create chamber");
      }

      const chamber = await res.json();

      // Assign doctors
      if (selectedDoctorIds.length > 0) {
        await fetch(`/api/chambers/${chamber.id}/doctors`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ doctorIds: selectedDoctorIds }),
        });
      }

      router.push("/dashboard/settings/chambers");
      router.refresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 bg-primary-600 rounded-lg flex items-center justify-center">
          <Building2 size={20} className="text-white" />
        </div>
        <div>
          <h1 className="page-title">Add Chamber</h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Create a new clinic location with its own print layout
          </p>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Basic Info */}
        <div className="bg-white rounded-xl border border-slate-200/60 shadow-sm overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/50">
            <h3 className="text-sm font-semibold text-slate-700">
              Chamber Details
            </h3>
          </div>
          <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="form-label">
                Chamber Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="form-input"
                placeholder="e.g. Main Branch, Mirpur Chamber"
                required
              />
            </div>
            <div>
              <label className="form-label">Phone</label>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="form-input"
                placeholder="01700000000"
              />
            </div>
            <div className="md:col-span-2">
              <label className="form-label">Address</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="form-input"
                placeholder="Street, City, Country"
              />
            </div>
            <div className="md:col-span-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isDefault}
                  onChange={(e) => setForm({ ...form, isDefault: e.target.checked })}
                  className="rounded"
                />
                <span className="text-sm text-slate-700">
                  Set as default chamber
                </span>
                <span className="text-xs text-slate-400">
                  (used when no chamber is selected)
                </span>
              </label>
            </div>
          </div>
        </div>

        {/* Doctor Assignment */}
        <div className="bg-white rounded-xl border border-slate-200/60 shadow-sm overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/50">
            <h3 className="text-sm font-semibold text-slate-700">
              Assigned Doctors
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Select which doctors practice at this chamber
            </p>
          </div>
          <div className="p-5">
            {doctors.length === 0 ? (
              <p className="text-sm text-slate-400">No doctors available</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                {doctors.map((d) => (
                  <label
                    key={d.id}
                    className={`flex items-center gap-2 p-3 border rounded-lg cursor-pointer transition-colors ${
                      selectedDoctorIds.includes(d.id)
                        ? "border-primary-500 bg-primary-50"
                        : "border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={selectedDoctorIds.includes(d.id)}
                      onChange={() => toggleDoctor(d.id)}
                      className="rounded"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-800 truncate">
                        {d.firstName} {d.lastName}
                      </p>
                      {d.designation && (
                        <p className="text-xs text-slate-500 truncate">
                          {d.designation}
                        </p>
                      )}
                    </div>
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Print Layout */}
        <div className="bg-white rounded-xl border border-slate-200/60 shadow-sm overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/50">
            <h3 className="text-sm font-semibold text-slate-700">Chamber&apos;s fallback print header</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Each doctor sets their own prescription header, footer and pad for this chamber in{" "}
              <Link href="/dashboard/settings/print-layout" className="font-medium text-primary-700 hover:underline">Settings → Print Layout</Link>.
              The header below is used only for a doctor who has not set their own yet, and on money receipts with no doctor.
            </p>
          </div>
          <div className="p-5">
            <label className="flex items-start gap-3 cursor-pointer p-3 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors mb-4">
              <input
                type="checkbox"
                checked={form.printHeaderDisabled}
                onChange={(e) => setForm({ ...form, printHeaderDisabled: e.target.checked })}
                className="rounded mt-0.5"
              />
              <div>
                <span className="text-sm font-medium text-slate-700 block">
                  Pre-printed pad (disable digital header)
                </span>
                <span className="text-xs text-slate-400 block mt-0.5">
                  If your prescription pad already has a printed header, enable this to leave blank space instead of printing a digital header.
                </span>
              </div>
            </label>

            {form.printHeaderDisabled && (
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 mb-4">
                <label className="form-label text-amber-800">
                  Header blank space height (pixels)
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min="40"
                    max="300"
                    value={form.printHeaderHeight}
                    onChange={(e) => setForm({ ...form, printHeaderHeight: parseInt(e.target.value) })}
                    className="flex-1"
                  />
                  <input
                    type="number"
                    min="40"
                    max="300"
                    value={form.printHeaderHeight}
                    onChange={(e) => setForm({ ...form, printHeaderHeight: parseInt(e.target.value) || 120 })}
                    className="form-input w-20 text-sm"
                  />
                  <span className="text-xs text-amber-700">px</span>
                </div>
                <p className="text-xs text-amber-600 mt-2">
                  Adjust this to match the height of your pre-printed header area. Preview below.
                </p>
                {/* Preview */}
                <div className="mt-3 border border-dashed border-amber-300 rounded bg-white">
                  <div
                    style={{ height: `${form.printHeaderHeight}px` }}
                    className="flex items-center justify-center text-xs text-amber-400 italic"
                  >
                    Pre-printed header area ({form.printHeaderHeight}px)
                  </div>
                  <div className="border-t border-amber-200 p-2 text-xs text-slate-500">
                    ← Prescription content starts here
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {!form.printHeaderDisabled && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-xl border border-slate-200/60 shadow-sm overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/50">
              <h3 className="text-sm font-semibold text-slate-700">
                Header — Left Side
              </h3>
            </div>
            <div className="p-4">
              <RichTextEditor
                content={form.printHeaderLeft}
                onChange={(html) => setForm({ ...form, printHeaderLeft: html })}
                placeholder="Doctor name, qualifications..."
              />
            </div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200/60 shadow-sm overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/50">
              <h3 className="text-sm font-semibold text-slate-700">
                Header — Right Side
              </h3>
            </div>
            <div className="p-4">
              <RichTextEditor
                content={form.printHeaderRight}
                onChange={(html) => setForm({ ...form, printHeaderRight: html })}
                placeholder="Clinic info, registration..."
              />
            </div>
          </div>
        </div>
        )}

        <div className="bg-white rounded-xl border border-slate-200/60 shadow-sm overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/50">
            <h3 className="text-sm font-semibold text-slate-700">Footer</h3>
          </div>
          <div className="p-4">
            <RichTextEditor
              content={form.printFooter}
              onChange={(html) => setForm({ ...form, printFooter: html })}
              placeholder="Footer text..."
            />
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => router.back()}
            className="btn-secondary"
          >
            Cancel
          </button>
          <button type="submit" disabled={loading} className="btn-primary">
            <Save size={15} />
            {loading ? "Saving..." : "Create Chamber"}
          </button>
        </div>
      </form>
    </div>
  );
}
