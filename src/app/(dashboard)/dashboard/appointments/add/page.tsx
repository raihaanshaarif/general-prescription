"use client";

import { useState, useEffect, useRef } from "react";
import { DoctorDay } from "@/components/appointments/doctor-day";
import { useRouter, useSearchParams } from "next/navigation";
import { CalendarPlus, Search, UserPlus } from "lucide-react";
import { PhoneMatches } from "@/components/patients/phone-matches";
import { VISIT_TYPES, type VisitType } from "@/lib/visit-type";

interface PatientOption {
  id: number;
  patientNo: number;
  name: string;
  phone?: string | null;
}

/** Local date and time as the datetime-local input wants it, e.g. 2026-12-02T10:30 */
function nowForInput(): string {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

export default function AddAppointmentPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedPatientId = searchParams.get("patientId") || "";
  // A day picked on the Calendar: book that day, at 10 AM unless it is today
  const presetDay = /^\d{4}-\d{2}-\d{2}$/.test(searchParams.get("date") || "") ? searchParams.get("date")! : "";

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  // Double-booking warnings from the server; "Book anyway" resubmits with force
  const [conflicts, setConflicts] = useState<string[]>([]);
  const forceRef = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [patients, setPatients] = useState<PatientOption[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [selectedPatient, setSelectedPatient] = useState(preselectedPatientId);
  const [selectedDoctor, setSelectedDoctor] = useState("");
  const [datetime, setDatetime] = useState(() =>
    presetDay && presetDay !== nowForInput().slice(0, 10) ? `${presetDay}T10:00` : nowForInput(),
  );
  const [patientQuery, setPatientQuery] = useState("");
  const [pickedPatient, setPickedPatient] = useState<PatientOption | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  // Register a patient right here instead of leaving for the Add Patient screen
  const [patientMode, setPatientMode] = useState<"existing" | "new">("existing");
  const [newPatient, setNewPatient] = useState({ name: "", phone: "", gender: "", age: "" });
  const [duplicatePatient, setDuplicatePatient] = useState(false);

  const [visitType, setVisitType] = useState<VisitType>(preselectedPatientId ? "follow_up" : "new");
  // Once the user picks a visit type by hand, stop changing it for them
  const [visitTypeTouched, setVisitTypeTouched] = useState(false);
  const suggestVisitType = (type: VisitType) => {
    if (!visitTypeTouched) setVisitType(type);
  };

  // Server-side patient search; a preselected patient is fetched by ID so it shows in the list.
  useEffect(() => {
    const q = patientQuery.trim() || preselectedPatientId;
    const t = setTimeout(() => {
      fetch(`/api/patients${q ? `?q=${encodeURIComponent(q)}` : ""}`)
        .then((r) => r.json())
        .then((rows) => setPatients(Array.isArray(rows) ? rows : []))
        .catch(console.error);
    }, 250);
    return () => clearTimeout(t);
  }, [patientQuery, preselectedPatientId]);

  // A patient passed in the URL arrives as an ID only; show their name once the search returns it
  useEffect(() => {
    if (!selectedPatient || pickedPatient) return;
    const match = patients.find((p) => String(p.id) === selectedPatient);
    if (match) setPickedPatient(match);
  }, [patients, selectedPatient, pickedPatient]);

  useEffect(() => {
    fetch("/api/users?type=doctor&chamber=active")
      .then((r) => r.json())
      .then((rows) => {
        const list = Array.isArray(rows) ? rows : [];
        setDoctors(list);
        // A single-doctor clinic should not have to pick the doctor every time
        if (list.length === 1) setSelectedDoctor(String(list[0].id));
      })
      .catch(console.error);
  }, []);

  const selectExistingPatient = (p: PatientOption) => {
    setPatients((list) => (list.some((x) => x.id === p.id) ? list : [p, ...list]));
    setSelectedPatient(String(p.id));
    setPickedPatient(p);
    setPatientQuery("");
    setPatientMode("existing");
    setDuplicatePatient(false);
    suggestVisitType("follow_up");
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    const force = forceRef.current;
    forceRef.current = false;
    setConflicts([]);

    const formData = new FormData(e.currentTarget);

    try {
      let patientId: string | number = selectedPatient;

      if (patientMode === "new") {
        if (!newPatient.name.trim()) throw new Error("Enter the new patient's name");
        if (duplicatePatient) throw new Error("This patient is already registered with this phone number. Use the existing patient.");
        const res = await fetch("/api/patients", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: newPatient.name.trim(),
            phone: newPatient.phone.trim(),
            gender: newPatient.gender,
            age: newPatient.age ? Number(newPatient.age) : null,
          }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => null);
          throw new Error(err?.error || "Could not register the patient");
        }
        const created: PatientOption = await res.json();
        patientId = created.id;
        // If booking fails below, a retry must reuse this patient, not register them again
        selectExistingPatient(created);
        setNewPatient({ name: "", phone: "", gender: "", age: "" });
      }

      if (!patientId) throw new Error("Select a patient, or register a new one");

      const res = await fetch("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patientId,
          doctorId: formData.get("doctorId"),
          // The picker gives local time with no zone; send an exact moment
          datetime: new Date(String(formData.get("datetime"))).toISOString(),
          notes: formData.get("notes"),
          visitType,
          force,
        }),
      });

      if (res.status === 409) {
        const body = await res.json().catch(() => null);
        if (body?.needsConfirm) {
          setConflicts(body.conflicts ?? []);
          return;
        }
      }
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.error || "Failed to create appointment");
      }

      router.push("/dashboard/appointments");
      router.refresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const tab = (mode: "existing" | "new", label: string, Icon: typeof Search) => (
    <button
      type="button"
      onClick={() => {
        setPatientMode(mode);
        suggestVisitType(mode === "new" ? "new" : "follow_up");
      }}
      aria-pressed={patientMode === mode}
      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${
        patientMode === mode
          ? "bg-white text-primary-700 shadow-soft dark:bg-slate-950 dark:text-primary-300"
          : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
      }`}
    >
      <Icon size={14} aria-hidden />
      {label}
    </button>
  );

  return (
    <div className="max-w-2xl mx-auto">
      <div className="flex items-center gap-3 mb-5">
        <div className="w-10 h-10 bg-primary-600 rounded-lg flex items-center justify-center">
          <CalendarPlus size={20} className="text-white" />
        </div>
        <h1 className="page-title">Add Appointment</h1>
      </div>

      {error && (
        <div role="alert" className="bg-red-50 dark:bg-red-950 border border-red-200 dark:border-slate-800 text-red-700 dark:text-red-300 px-4 py-3 rounded-lg mb-4 text-[13px]">
          {error}
        </div>
      )}

      {conflicts.length > 0 && (
        <div role="alert" className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-[13px] text-amber-900 dark:border-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
          <p className="font-semibold">This may be a double booking</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {conflicts.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              className="btn-primary btn-sm"
              onClick={() => {
                forceRef.current = true;
                formRef.current?.requestSubmit();
              }}
            >
              Book anyway
            </button>
            <button type="button" className="btn-secondary btn-sm" onClick={() => setConflicts([])}>
              Change the booking
            </button>
          </div>
        </div>
      )}

      <form ref={formRef} onSubmit={handleSubmit} className="card space-y-5">
        {/* Patient */}
        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="form-label mb-0">
              Patient <span className="text-red-500">*</span>
            </span>
            <div role="group" aria-label="Patient" className="inline-flex rounded-lg border border-slate-300 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800">
              {tab("existing", "Existing patient", Search)}
              {tab("new", "New patient", UserPlus)}
            </div>
          </div>

          {patientMode === "existing" ? (
            pickedPatient ? (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-primary-200 bg-primary-50/50 px-3 py-2.5 dark:border-primary-500/30 dark:bg-primary-500/5">
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-semibold text-slate-900 dark:text-slate-100">{pickedPatient.name}</p>
                  <p className="text-[12px] text-slate-500">
                    PIDN-{pickedPatient.patientNo}
                    {pickedPatient.phone ? ` · ${pickedPatient.phone}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-secondary btn-sm shrink-0"
                  onClick={() => {
                    setSelectedPatient("");
                    setPickedPatient(null);
                    setPatientQuery("");
                  }}
                >
                  Change
                </button>
              </div>
            ) : (
              <div>
                <div className="relative">
                  <Search size={15} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    autoFocus
                    value={patientQuery}
                    onChange={(e) => {
                      setPatientQuery(e.target.value);
                      setActiveIndex(0);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowDown") {
                        e.preventDefault();
                        setActiveIndex((i) => Math.min(i + 1, patients.length - 1));
                      } else if (e.key === "ArrowUp") {
                        e.preventDefault();
                        setActiveIndex((i) => Math.max(i - 1, 0));
                      } else if (e.key === "Enter") {
                        // Enter picks the highlighted patient instead of submitting the form
                        e.preventDefault();
                        const p = patients[activeIndex];
                        if (p) selectExistingPatient(p);
                      }
                    }}
                    className="form-input pl-9"
                    placeholder="Type a name, phone or ID, then click the patient"
                    aria-label="Search patients"
                    role="combobox"
                    aria-expanded={patients.length > 0}
                    aria-controls="patient-results"
                  />
                </div>
                {patients.length > 0 && (
                  <ul
                    id="patient-results"
                    role="listbox"
                    aria-label="Patients"
                    className="mt-1.5 max-h-56 overflow-y-auto rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
                  >
                    {patients.map((p, i) => (
                      <li key={p.id} role="option" aria-selected={i === activeIndex}>
                        <button
                          type="button"
                          onClick={() => selectExistingPatient(p)}
                          onMouseEnter={() => setActiveIndex(i)}
                          className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-[13px] ${
                            i === activeIndex ? "bg-primary-50 dark:bg-primary-500/10" : ""
                          }`}
                        >
                          <span className="truncate font-medium text-slate-900 dark:text-slate-100">{p.name}</span>
                          <span className="shrink-0 text-[12px] text-slate-500">
                            PIDN-{p.patientNo}
                            {p.phone ? ` · ${p.phone}` : ""}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {patientQuery.trim() && patients.length === 0 && (
                  <p className="mt-1.5 text-[12px] text-slate-500">
                    No patient found.{" "}
                    <button
                      type="button"
                      className="link"
                      onClick={() => {
                        const q = patientQuery.trim();
                        const isPhone = /^[\d+\s-]+$/.test(q);
                        setNewPatient((n) => ({ ...n, name: isPhone ? n.name : q, phone: isPhone ? q : n.phone }));
                        setPatientMode("new");
                        suggestVisitType("new");
                      }}
                    >
                      Register &quot;{patientQuery.trim()}&quot; as a new patient
                    </button>
                  </p>
                )}
              </div>
            )
          ) : (
            <div className="rounded-lg border border-primary-200 bg-primary-50/40 p-3 dark:border-primary-500/30 dark:bg-primary-500/5">
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <div className="col-span-2">
                  <label htmlFor="new-patient-name" className="form-label">
                    Full name <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="new-patient-name"
                    type="text"
                    required
                    autoFocus
                    maxLength={200}
                    value={newPatient.name}
                    onChange={(e) => setNewPatient({ ...newPatient, name: e.target.value })}
                    className="form-input"
                    placeholder="Patient name"
                  />
                </div>
                <div className="col-span-2">
                  <label htmlFor="new-patient-phone" className="form-label">
                    Phone
                  </label>
                  <input
                    id="new-patient-phone"
                    type="tel"
                    maxLength={20}
                    value={newPatient.phone}
                    onChange={(e) => setNewPatient({ ...newPatient, phone: e.target.value })}
                    className="form-input"
                    placeholder="01XXXXXXXXX"
                  />
                </div>
                <div className="col-span-1 md:col-span-2">
                  <label htmlFor="new-patient-gender" className="form-label">
                    Gender
                  </label>
                  <select
                    id="new-patient-gender"
                    value={newPatient.gender}
                    onChange={(e) => setNewPatient({ ...newPatient, gender: e.target.value })}
                    className="form-input"
                  >
                    <option value="">Select</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div className="col-span-1 md:col-span-2">
                  <label htmlFor="new-patient-age" className="form-label">
                    Age (years)
                  </label>
                  <input
                    id="new-patient-age"
                    type="number"
                    min={0}
                    max={150}
                    value={newPatient.age}
                    onChange={(e) => setNewPatient({ ...newPatient, age: e.target.value })}
                    className="form-input"
                    placeholder="Age"
                  />
                </div>
              </div>
              {patientMode === "new" && (
                <div className="mt-3">
                  <PhoneMatches phone={newPatient.phone} name={newPatient.name} onBlocked={setDuplicatePatient} onUse={(p) => selectExistingPatient(p)} />
                </div>
              )}
              <p className="form-hint">
                The patient is registered when you create the appointment. You can add the rest of their details later from the patient page.
              </p>
            </div>
          )}
        </div>

        {/* Visit type */}
        <div>
          <span className="form-label">
            Visit type <span className="text-red-500">*</span>
          </span>
          <div role="radiogroup" aria-label="Visit type" className="grid grid-cols-3 gap-2">
            {VISIT_TYPES.map((t) => (
              <button
                key={t.value}
                type="button"
                role="radio"
                aria-checked={visitType === t.value}
                onClick={() => {
                  setVisitType(t.value);
                  setVisitTypeTouched(true);
                }}
                className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                  visitType === t.value
                    ? "border-primary-500 bg-primary-50 ring-2 ring-primary-500/20 dark:bg-primary-500/10"
                    : "border-slate-300 bg-white hover:border-primary-300 dark:border-slate-700 dark:bg-slate-900"
                }`}
              >
                <span className={`block text-[13px] font-semibold ${visitType === t.value ? "text-primary-800 dark:text-primary-200" : "text-slate-800 dark:text-slate-100"}`}>
                  {t.label}
                </span>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400">{t.hint}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="appointment-doctor" className="form-label">
              Doctor <span className="text-red-500">*</span>
            </label>
            <select
              id="appointment-doctor"
              name="doctorId"
              className="form-input"
              required
              value={selectedDoctor}
              onChange={(e) => setSelectedDoctor(e.target.value)}
            >
              <option value="">Select Doctor</option>
              {doctors.map((d: any) => (
                <option key={d.id} value={d.id}>
                  {d.firstName} {d.lastName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="appointment-datetime" className="form-label">
              Date & Time <span className="text-red-500">*</span>
            </label>
            <input
              id="appointment-datetime"
              name="datetime"
              type="datetime-local"
              className="form-input"
              value={datetime}
              onChange={(e) => setDatetime(e.target.value)}
              suppressHydrationWarning
              required
            />
          </div>
        </div>

        <DoctorDay
          doctorId={selectedDoctor}
          doctorName={doctors.find((d: any) => String(d.id) === selectedDoctor)?.firstName ?? ""}
          datetime={datetime}
          onPickTime={(t) => setDatetime(t)}
        />

        <div>
          <label htmlFor="appointment-notes" className="form-label">Notes</label>
          <textarea
            id="appointment-notes"
            name="notes"
            className="form-input"
            rows={2}
            placeholder="Additional notes..."
          />
        </div>

        <div className="flex gap-3 pt-1">
          <button
            type="submit"
            disabled={loading}
            className="btn-primary disabled:opacity-50"
          >
            {loading ? "Creating..." : patientMode === "new" ? "Register patient & create appointment" : "Create Appointment"}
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
