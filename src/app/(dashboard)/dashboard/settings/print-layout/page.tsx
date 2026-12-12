"use client";

import { useCallback, useEffect, useState } from "react";
import { Save, Eye, EyeOff, Copy, RotateCcw } from "lucide-react";
import { RichTextEditor } from "@/components/rich-text-editor";
import { sanitizeHtml } from "@/lib/sanitize-html";
import { RX_LANGUAGES, type RxLanguage } from "@/lib/rx-language";

interface Layout {
  printHeaderLeft: string;
  printHeaderRight: string;
  printFooter: string;
  printHeaderDisabled: boolean;
  printHeaderHeight: number;
}

interface LayoutResponse {
  doctors: { id: number; firstName: string; lastName: string }[];
  doctorId: number | null;
  chambers: { id: number; name: string; hasOwnLayout: boolean }[];
  chamberId: number | null;
  layout: Layout | null;
  isOwn: boolean;
  rxLanguage?: RxLanguage;
  signature?: string | null;
  error?: string;
}

const EMPTY: Layout = {
  printHeaderLeft: "",
  printHeaderRight: "",
  printFooter: "",
  printHeaderDisabled: false,
  printHeaderHeight: 120,
};

/**
 * Each doctor has their own prescription layout in each chamber they work at:
 * header left, header right, footer and the pre-printed pad setting.
 * Until a doctor saves one for a chamber, that chamber's general layout prints.
 */
export default function PrintLayoutPage() {
  const [data, setData] = useState<LayoutResponse | null>(null);
  const [layout, setLayout] = useState<Layout>(EMPTY);
  // Rich text editors keep their own state, so they are re-created when another layout is loaded
  const [editorKey, setEditorKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [copyFrom, setCopyFrom] = useState("");

  const load = useCallback(async (doctorId?: number | null, chamberId?: number | null) => {
    const params = new URLSearchParams();
    if (doctorId) params.set("doctorId", String(doctorId));
    if (chamberId) params.set("chamberId", String(chamberId));
    const res = await fetch(`/api/print-layout?${params}`);
    const json: LayoutResponse = await res.json();
    if (!res.ok) {
      setData({ doctors: [], doctorId: null, chambers: [], chamberId: null, layout: null, isOwn: false, error: json.error });
    } else {
      setData(json);
      setLayout(json.layout ?? EMPTY);
      setEditorKey((k) => k + 1);
      setCopyFrom("");
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const flash = (ok: boolean, text: string) => {
    setMessage({ ok, text });
    setTimeout(() => setMessage(null), 3500);
  };

  const save = async (body: Record<string, unknown>, done: string) => {
    if (!data?.doctorId || !data.chamberId) return;
    setSaving(true);
    const res = await fetch("/api/print-layout", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ doctorId: data.doctorId, chamberId: data.chamberId, ...body }),
    });
    setSaving(false);
    if (!res.ok) {
      flash(false, (await res.json().catch(() => null))?.error || "Failed to save");
      return false;
    }
    flash(true, done);
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (await save({ ...layout }, "Print layout saved")) {
      setData((d) =>
        d && {
          ...d,
          isOwn: true,
          chambers: d.chambers.map((c) => (c.id === d.chamberId ? { ...c, hasOwnLayout: true } : c)),
        }
      );
    }
  };

  const useChamberDefault = async () => {
    if (!confirm("Remove this layout and print with the chamber's general layout instead?")) return;
    if (await save({ useChamberDefault: true }, "Now using the chamber's general layout")) {
      load(data?.doctorId, data?.chamberId);
    }
  };

  // The doctor's prescription language: saved at once, for all their chambers
  const saveLanguage = async (rxLanguage: RxLanguage) => {
    if (!data?.doctorId) return;
    const before = data.rxLanguage;
    setData({ ...data, rxLanguage });
    const res = await fetch("/api/print-layout", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ doctorId: data.doctorId, rxLanguage }),
    });
    if (!res.ok) {
      setData((d) => d && { ...d, rxLanguage: before });
      flash(false, (await res.json().catch(() => null))?.error || "Failed to save");
    } else flash(true, rxLanguage === "bn" ? "Medicine lines and advice are now in Bangla" : "Medicine lines and advice are now in English");
  };

  // The doctor's signature: shrunk in the browser to a small PNG, saved at once, for all their chambers
  const saveSignature = async (signature: string | null) => {
    if (!data?.doctorId) return;
    const res = await fetch("/api/print-layout", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ doctorId: data.doctorId, signature }),
    });
    if (!res.ok) return flash(false, (await res.json().catch(() => null))?.error || "Failed to save");
    setData((d) => d && { ...d, signature });
    flash(true, signature ? "Signature saved. It now prints on this doctor's prescriptions" : "Signature removed");
  };

  const uploadSignature = async (file: File | undefined) => {
    if (!file) return;
    try {
      const image = await createImageBitmap(file);
      const scale = Math.min(1, 480 / image.width, 180 / image.height);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(image.width * scale);
      canvas.height = Math.round(image.height * scale);
      canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
      await saveSignature(canvas.toDataURL("image/png"));
    } catch {
      flash(false, "That file is not an image this browser can read. Use a PNG or JPG");
    }
  };

  // Loads another chamber's layout into the form; nothing is saved until Save is pressed
  const copyFromChamber = async () => {
    if (!copyFrom || !data?.doctorId) return;
    const res = await fetch(`/api/print-layout?doctorId=${data.doctorId}&chamberId=${copyFrom}`);
    const json: LayoutResponse = await res.json();
    if (!res.ok || !json.layout) {
      flash(false, "Could not load that chamber's layout");
      return;
    }
    setLayout(json.layout);
    setEditorKey((k) => k + 1);
    flash(true, "Copied. Change what differs here, then press Save Layout.");
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 border-[3px] border-slate-200 dark:border-slate-800 border-t-primary-600 rounded-full animate-spin"></div>
      </div>
    );
  }

  const chamber = data?.chambers.find((c) => c.id === data.chamberId);
  const otherChambers = data?.chambers.filter((c) => c.id !== data.chamberId) ?? [];
  const cardClass = "bg-white dark:bg-slate-900 rounded-xl border border-slate-200/60 dark:border-slate-800 shadow-sm overflow-hidden";
  const cardHead = "px-5 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900";

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="page-header">
        <div>
          <h2 className="page-title">Print Layout</h2>
          <p className="text-sm text-slate-400 dark:text-slate-400 mt-0.5">
            Each doctor has their own prescription header and footer in each chamber
          </p>
        </div>
        {chamber && (
          <button onClick={() => setShowPreview(!showPreview)} className="btn-secondary">
            {showPreview ? <EyeOff size={15} /> : <Eye size={15} />}
            {showPreview ? "Hide Preview" : "Show Preview"}
          </button>
        )}
      </div>

      {message && (
        <div
          className={`px-4 py-3 rounded-lg text-sm ${
            message.ok
              ? "bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-slate-800"
              : "bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-300 border border-red-200 dark:border-slate-800"
          }`}
        >
          {message.text}
        </div>
      )}

      {data?.error ? (
        <div className="card text-sm text-slate-600 dark:text-slate-300">
          The print layout belongs to each doctor. Log in as the doctor, or ask an admin, to change it.
        </div>
      ) : (
        <>
          {/* Whose layout, and where */}
          <div className={`${cardClass} p-5 grid grid-cols-1 md:grid-cols-2 gap-4`}>
            {data && data.doctors.length > 0 && (
              <div>
                <label className="form-label" htmlFor="pl-doctor">Doctor</label>
                <select
                  id="pl-doctor"
                  className="form-input"
                  value={data.doctorId ?? ""}
                  onChange={(e) => load(Number(e.target.value), null)}
                >
                  {data.doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.firstName} {d.lastName}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="form-label" htmlFor="pl-chamber">Chamber</label>
              <select
                id="pl-chamber"
                className="form-input"
                value={data?.chamberId ?? ""}
                onChange={(e) => load(data?.doctorId, Number(e.target.value))}
                disabled={!data?.chambers.length}
              >
                {data?.chambers.length ? (
                  data.chambers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.hasOwnLayout ? "" : " (chamber's general layout)"}
                    </option>
                  ))
                ) : (
                  <option value="">No chamber assigned</option>
                )}
              </select>
            </div>
            {chamber && (
              <p className="md:col-span-2 text-xs text-slate-500 dark:text-slate-400">
                {data?.isOwn ? (
                  <>
                    <span className="badge badge-completed mr-1.5">Own layout</span>
                    Prescriptions of this doctor at {chamber.name} print with the layout below.
                  </>
                ) : (
                  <>
                    <span className="badge badge-pending mr-1.5">Chamber layout</span>
                    This doctor has no layout of their own at {chamber.name} yet, so the chamber&apos;s general layout
                    prints. It is shown below as a starting point. Press Save Layout to make it this doctor&apos;s own.
                  </>
                )}
              </p>
            )}
          </div>

          {data?.doctorId && (
            <div className={`${cardClass} p-5`}>
              <label className="form-label" htmlFor="pl-language">Prescription language</label>
              <div className="flex flex-col md:flex-row md:items-center gap-3">
                <select
                  id="pl-language"
                  className="form-input md:w-60"
                  value={data.rxLanguage ?? "en"}
                  onChange={(e) => saveLanguage(e.target.value as RxLanguage)}
                >
                  {RX_LANGUAGES.map((l) => (
                    <option key={l.value} value={l.value}>
                      {l.label}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  The prescription editor offers only this language&apos;s doses, meal times, durations and advice, in
                  every chamber. Prescriptions already written keep their words.
                </p>
              </div>
            </div>
          )}

          {data?.doctorId && (
            <div className={`${cardClass} p-5`}>
              <label className="form-label" htmlFor="pl-signature">Signature</label>
              <div className="flex flex-col md:flex-row md:items-center gap-3">
                {data.signature && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={data.signature} alt="Saved signature" className="h-14 rounded border border-slate-200 bg-white p-1" />
                )}
                <input
                  id="pl-signature"
                  type="file"
                  accept="image/png,image/jpeg"
                  className="form-input md:w-72"
                  onChange={(e) => {
                    uploadSignature(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
                {data.signature && (
                  <button type="button" className="btn-secondary btn-sm" onClick={() => saveSignature(null)}>
                    Remove
                  </button>
                )}
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  A photo or scan of the signature on white paper, PNG or JPG. Once uploaded it prints above the
                  doctor&apos;s name on every prescription, in every chamber.
                </p>
              </div>
            </div>
          )}

          {!chamber ? (
            <div className="card text-sm text-slate-600 dark:text-slate-300">
              This doctor is not assigned to any chamber yet. Assign one in Settings → Chambers or in the doctor&apos;s
              profile first.
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              {otherChambers.length > 0 && (
                <div className={`${cardClass} p-4 flex flex-wrap items-end gap-3`}>
                  <div className="min-w-[14rem] flex-1">
                    <label className="form-label" htmlFor="pl-copy">Copy from another chamber</label>
                    <select id="pl-copy" className="form-input" value={copyFrom} onChange={(e) => setCopyFrom(e.target.value)}>
                      <option value="">Choose a chamber…</option>
                      {otherChambers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button type="button" onClick={copyFromChamber} disabled={!copyFrom} className="btn-secondary disabled:opacity-50">
                    <Copy size={15} />
                    Copy
                  </button>
                </div>
              )}

              {/* Pre-printed pad */}
              <div className={cardClass}>
                <div className={cardHead}>
                  <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Print Header</h3>
                </div>
                <div className="p-5">
                  <label className="flex items-start gap-3 cursor-pointer p-3 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                    <input
                      type="checkbox"
                      checked={layout.printHeaderDisabled}
                      onChange={(e) => setLayout({ ...layout, printHeaderDisabled: e.target.checked })}
                      className="rounded mt-0.5"
                    />
                    <div>
                      <span className="text-sm font-medium text-slate-700 dark:text-slate-200 block">
                        Pre-printed pad (disable digital header)
                      </span>
                      <span className="text-xs text-slate-400 block mt-0.5">
                        Leave blank space for the pre-printed prescription pad used at this chamber.
                      </span>
                    </div>
                  </label>

                  {layout.printHeaderDisabled && (
                    <div className="mt-4 bg-amber-50 border border-amber-200 rounded-lg p-4">
                      <label className="form-label text-amber-800">Header blank space height (pixels)</label>
                      <div className="flex items-center gap-3">
                        <input
                          type="range"
                          min="40"
                          max="300"
                          value={layout.printHeaderHeight}
                          onChange={(e) => setLayout({ ...layout, printHeaderHeight: parseInt(e.target.value) })}
                          className="flex-1"
                        />
                        <input
                          type="number"
                          min="40"
                          max="300"
                          value={layout.printHeaderHeight}
                          onChange={(e) => setLayout({ ...layout, printHeaderHeight: parseInt(e.target.value) || 120 })}
                          className="form-input w-20 text-sm"
                        />
                        <span className="text-xs text-amber-700">px</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {!layout.printHeaderDisabled && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  <div className={cardClass}>
                    <div className={cardHead}>
                      <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Header — Left Side</h3>
                      <p className="text-xs text-slate-400 dark:text-slate-400 mt-0.5">
                        Doctor name, qualifications, specialization
                      </p>
                    </div>
                    <div className="p-4">
                      <RichTextEditor
                        key={`left-${editorKey}`}
                        content={layout.printHeaderLeft}
                        onChange={(html) => setLayout((l) => ({ ...l, printHeaderLeft: html }))}
                        placeholder="e.g. Dr. Abul Bashar Biswas&#10;MD CO (Russia)&#10;Medicine Specialist"
                      />
                    </div>
                  </div>
                  <div className={cardClass}>
                    <div className={cardHead}>
                      <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Header — Right Side</h3>
                      <p className="text-xs text-slate-400 dark:text-slate-400 mt-0.5">
                        Chamber name, address, visiting hours, contact
                      </p>
                    </div>
                    <div className="p-4">
                      <RichTextEditor
                        key={`right-${editorKey}`}
                        content={layout.printHeaderRight}
                        onChange={(html) => setLayout((l) => ({ ...l, printHeaderRight: html }))}
                        placeholder="e.g. Medical Care Clinic&#10;BMDC Reg: No.A 32538&#10;Phone: 01700000000"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className={cardClass}>
                <div className={cardHead}>
                  <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Footer</h3>
                  <p className="text-xs text-slate-400 dark:text-slate-400 mt-0.5">
                    Appears at the bottom of printed prescriptions
                  </p>
                </div>
                <div className="p-4">
                  <RichTextEditor
                    key={`footer-${editorKey}`}
                    content={layout.printFooter}
                    onChange={(html) => setLayout((l) => ({ ...l, printFooter: html }))}
                    placeholder="e.g. Thank you for visiting us!"
                  />
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2">
                {data?.isOwn && (
                  <button type="button" onClick={useChamberDefault} disabled={saving} className="btn-secondary">
                    <RotateCcw size={15} />
                    Use chamber&apos;s general layout
                  </button>
                )}
                <button type="submit" disabled={saving} className="btn-primary">
                  <Save size={15} />
                  {saving ? "Saving..." : "Save Layout"}
                </button>
              </div>
            </form>
          )}

          {showPreview && chamber && (
            <div className={cardClass}>
              <div className={cardHead}>
                <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Print Preview</h3>
              </div>
              <div className="p-8">
                {layout.printHeaderDisabled ? (
                  <div
                    style={{ height: `${layout.printHeaderHeight}px` }}
                    className="mb-6 flex items-center justify-center border border-dashed border-amber-300 text-xs italic text-amber-500"
                  >
                    Pre-printed header area ({layout.printHeaderHeight}px)
                  </div>
                ) : (
                  <div className="flex justify-between items-start border-b-2 border-slate-300 dark:border-slate-800 pb-4 mb-6">
                    <div
                      className="text-sm"
                      dangerouslySetInnerHTML={{
                        __html: sanitizeHtml(layout.printHeaderLeft) || '<span class="text-slate-300">[Left header]</span>',
                      }}
                    />
                    <div
                      className="text-sm text-right"
                      dangerouslySetInnerHTML={{
                        __html: sanitizeHtml(layout.printHeaderRight) || '<span class="text-slate-300">[Right header]</span>',
                      }}
                    />
                  </div>
                )}
                <div className="min-h-[120px] text-sm text-slate-400">
                  <p className="text-xs">PN-1 | PIDN-1 | Sample Patient | Male | Age: 30 years</p>
                  <p className="mt-4 text-3xl font-serif italic text-slate-700 dark:text-slate-200">
                    R<sub>x</sub>
                  </p>
                  <p className="ml-4 mt-2">Amoxicillin 500mg &nbsp;&nbsp; 1+0+1 &nbsp;&nbsp; 7 days</p>
                </div>
                {layout.printFooter && (
                  <div className="border-t-2 border-slate-300 dark:border-slate-800 pt-4 mt-6">
                    <div className="text-sm" dangerouslySetInnerHTML={{ __html: sanitizeHtml(layout.printFooter) }} />
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
