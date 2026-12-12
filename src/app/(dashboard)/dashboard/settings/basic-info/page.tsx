"use client";

import { useState, useEffect } from "react";
import { Save } from "lucide-react";

export default function BasicInfoPage() {
  const [settings, setSettings] = useState({
    companyName: "",
    companyTagline: "",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((data) => {
        setSettings({
          companyName: data.companyName || "",
          companyTagline: data.companyTagline || "",
        });
        setLoading(false);
      });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage("");

    const res = await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settings),
    });

    if (res.ok) {
      setMessage("Settings saved successfully!");
    } else {
      setMessage("Failed to save settings");
    }
    setSaving(false);
  };

  if (loading) {
    return <div className="text-center py-8 text-slate-400 dark:text-slate-400">Loading...</div>;
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <h1 className="page-title">Basic Info</h1>

      {message && (
        <div
          className={`px-4 py-3 rounded-lg text-sm ${
            message.includes("success")
              ? "bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-slate-800"
              : "bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-300 border border-red-200 dark:border-slate-800"
          }`}
        >
          {message}
        </div>
      )}

      <form onSubmit={handleSubmit} className="card space-y-4">
        <div>
          <label className="form-label">Company Name</label>
          <input
            type="text"
            value={settings.companyName}
            onChange={(e) =>
              setSettings({ ...settings, companyName: e.target.value })
            }
            className="form-input"
            placeholder="Enter company name"
          />
        </div>
        <div>
          <label className="form-label">Company Tagline</label>
          <input
            type="text"
            value={settings.companyTagline}
            onChange={(e) =>
              setSettings({ ...settings, companyTagline: e.target.value })
            }
            className="form-input"
            placeholder="Enter tagline"
          />
        </div>
        <div className="pt-4">
          <button
            type="submit"
            disabled={saving}
            className="btn-primary flex items-center gap-2"
          >
            <Save size={18} />
            {saving ? "Saving..." : "Save Settings"}
          </button>
        </div>
      </form>
    </div>
  );
}
