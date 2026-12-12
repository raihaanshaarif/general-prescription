"use client";

import type { CSSProperties, RefObject } from "react";
import { formatDate } from "@/lib/utils";
import { TeethCross } from "@/components/teeth-cross";
import { sanitizeHtml } from "@/lib/sanitize-html";
import { teethToCross } from "@/lib/investigations";
import { isTapered, taperSteps, taperTotal, toBanglaDigits, usesBangla } from "@/lib/medicine-taper";
import { VITAL_FIELDS, formatMeal, formatReferralTarget, hasReferral, hasVitals } from "@/lib/prescription-extras";
import type { Medicine, PrescriptionData } from "@/lib/types";

/** Parts of the paper that can be clicked to jump to their field in the editor. */
export type RxSection =
  | "cc"
  | "medical"
  | "dental"
  | "oe"
  | "vitals"
  | "investigations"
  | "medicines"
  | "advice"
  | "note"
  | "referral"
  | "nextVisit";

interface Props {
  patient: { id: number; patientNo: number; name: string; gender: string; phone: string; bloodGroup: string; age: number | null };
  doctor: { name: string; designation: string };
  appointment: { id: number; datetime: string };
  data: PrescriptionData;
  settings: {
    printHeader: string;
    printHeaderLeft: string;
    printHeaderRight: string;
    printHeaderDisabled: boolean;
    printHeaderHeight: number;
  };
  /** A medicine still being typed in the editor; shown faded on screen, never printed. */
  draftMedicine?: Medicine | null;
  /** Section being edited, highlighted on screen. */
  activeSection?: RxSection | null;
  onSectionClick?: (section: RxSection) => void;
  paperRef?: RefObject<HTMLDivElement | null>;
  paperStyle?: CSSProperties;
}

// Helper to check if a record has valid teeth data
function hasValidTeeth(record: any): boolean {
  return !!(record.ult?.trim() || record.urt?.trim() || record.llt?.trim() || record.lrt?.trim());
}

// Helper to group records by teeth combination
function groupRecordsByTeeth(records: any[]): Array<{ teeth: any; items: any[] }> {
  const grouped: Record<string, any[]> = {};
  
  records.forEach((record) => {
    const key = `${record.ult}|${record.urt}|${record.llt}|${record.lrt}`;
    if (!grouped[key]) {
      grouped[key] = [];
    }
    grouped[key].push(record);
  });

  return Object.entries(grouped).map(([_, items]) => ({
    teeth: {
      ult: items[0].ult,
      urt: items[0].urt,
      llt: items[0].llt,
      lrt: items[0].lrt,
    },
    items,
  }));
}

/**
 * The printable prescription. The same markup is the live preview on screen
 * and the printed page.
 */
export function PrescriptionPaper({
  patient,
  doctor,
  appointment,
  data,
  settings,
  draftMedicine,
  activeSection,
  onSectionClick,
  paperRef,
  paperStyle,
}: Props) {
  const medicines = draftMedicine?.name.trim() ? [...data.medicines, draftMedicine] : data.medicines;

  const sec = (id: RxSection, extra = "") => ({
    "data-rx-section": id,
    className: `${extra} rx-section${activeSection === id ? " rx-section-active" : ""}${onSectionClick ? " rx-section-clickable" : ""}`,
    onClick: onSectionClick ? () => onSectionClick(id) : undefined,
    title: onSectionClick ? "Click to edit" : undefined,
  });

  return (
      <div ref={paperRef} className="prescription-paper overflow-hidden rounded-lg border border-slate-200 bg-white text-slate-900 shadow-elevated" style={paperStyle}>
        {/* Print Header - Left and Right OR blank space for pre-printed pad */}
        {settings.printHeaderDisabled ? (
          <div style={{ height: `${settings.printHeaderHeight}px`, borderBottom: "2px solid #cbd5e1" }}></div>
        ) : (
        <div style={{ borderBottom: "2px solid #cbd5e1", padding: "16px 20px" }}>
          {(settings.printHeaderLeft || settings.printHeaderRight) ? (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div
                className="text-sm [&_strong]:font-bold [&_p]:my-0.5"
                dangerouslySetInnerHTML={{ __html: sanitizeHtml(settings.printHeaderLeft) }}
              />
              <div
                className="text-sm text-right [&_strong]:font-bold [&_p]:my-0.5"
                dangerouslySetInnerHTML={{ __html: sanitizeHtml(settings.printHeaderRight) }}
              />
            </div>
          ) : settings.printHeader ? (
            <div dangerouslySetInnerHTML={{ __html: sanitizeHtml(settings.printHeader) }} />
          ) : (
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <div>
                <p style={{ fontSize: "14px", fontWeight: 700, color: "#1e293b", margin: 0 }}>{doctor.name}</p>
                {doctor.designation && (
                  <p style={{ fontSize: "12px", color: "#64748b", margin: "2px 0 0" }}>{doctor.designation}</p>
                )}
              </div>
              <div style={{ textAlign: "right" }}>
                <p style={{ fontSize: "14px", fontWeight: 700, color: "#1e293b", margin: 0 }}>{doctor.name}</p>
                {doctor.designation && (
                  <p style={{ fontSize: "12px", color: "#64748b", margin: "2px 0 0" }}>{doctor.designation}</p>
                )}
              </div>
            </div>
          )}
        </div>
        )}

        {/* Patient Biograph - compact */}
        <div style={{ borderBottom: "1px solid #e5e7eb", padding: "8px 16px", fontSize: "11px", lineHeight: "1.6" }}>
          <span style={{ color: "#6b7280" }}>PN-{appointment.id}</span>
          <span style={{ margin: "0 8px", color: "#d1d5db" }}>|</span>
          <span style={{ color: "#6b7280" }}>PIDN-{patient.patientNo}</span>
          <span style={{ margin: "0 8px", color: "#d1d5db" }}>|</span>
          <span style={{ fontWeight: 500 }}>{patient.name}</span>
          <span style={{ margin: "0 8px", color: "#d1d5db" }}>|</span>
          <span>{patient.gender || "—"}</span>
          <span style={{ margin: "0 8px", color: "#d1d5db" }}>|</span>
          <span>Age: {patient.age ? `${patient.age} years` : "—"}</span>
          <span style={{ margin: "0 8px", color: "#d1d5db" }}>|</span>
          {patient.bloodGroup && (
            <>
              <span>Blood: {patient.bloodGroup}</span>
              <span style={{ margin: "0 8px", color: "#d1d5db" }}>|</span>
            </>
          )}
          <span>Ph: {patient.phone || "—"}</span>
          <span style={{ margin: "0 8px", color: "#d1d5db" }}>|</span>
          <span style={{ color: "#6b7280" }}>{formatDate(appointment.datetime)}</span>
        </div>

      {/* Two column layout - using inline styles for print reliability */}
      <div style={{ display: "flex", width: "100%" }}>
        {/* LEFT: Prescription sidebar with categories */}
        <div style={{ width: "200px", minWidth: "200px", borderRight: "1px solid #e5e7eb" }}>

          {/* Vitals */}
          {hasVitals(data.vitals) && (
            <div {...sec("vitals")} style={{ borderBottom: "1px solid #e5e7eb", padding: "12px" }}>
              <div style={{ fontSize: "11px", fontWeight: 700, color: "#4b5563", textTransform: "uppercase", marginBottom: "4px" }}>
                VITALS
              </div>
              <ul style={{ fontSize: "11px", color: "#374151", margin: 0, padding: 0, listStyle: "none" }}>
                {VITAL_FIELDS.filter((f) => data.vitals[f.key].trim()).map((f) => (
                  <li key={f.key}>
                    {f.label}: {data.vitals[f.key].trim()} {f.unit}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Chief Complaint */}
          {data.chiefComplaints.length > 0 && (
            <div {...sec("cc")} style={{ borderBottom: "1px solid #e5e7eb", padding: "12px" }}>
              <div style={{ fontSize: "11px", fontWeight: 700, color: "#4b5563", textTransform: "uppercase", marginBottom: "4px" }}>
                CHIEF COMPLAINT
              </div>
              <ul style={{ fontSize: "11px", color: "#374151", margin: 0, padding: 0, listStyle: "none" }}>
                {data.chiefComplaints.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Medical History */}
          {data.medicalHistory.length > 0 && (
            <div {...sec("medical")} style={{ borderBottom: "1px solid #e5e7eb", padding: "12px" }}>
              <div style={{ fontSize: "11px", fontWeight: 700, color: "#4b5563", textTransform: "uppercase", marginBottom: "4px" }}>
                MEDICAL HISTORY
              </div>
              <ul style={{ fontSize: "11px", color: "#374151", margin: 0, padding: 0, listStyle: "none" }}>
                {data.medicalHistory.map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Dental History */}
          {data.dentalHistory.length > 0 && (
            <div {...sec("dental")} style={{ borderBottom: "1px solid #e5e7eb", padding: "12px" }}>
              <div style={{ fontSize: "11px", fontWeight: 700, color: "#4b5563", textTransform: "uppercase", marginBottom: "4px" }}>
                DENTAL HISTORY
              </div>
              <ul style={{ fontSize: "11px", color: "#374151", margin: 0, padding: 0, listStyle: "none" }}>
                {data.dentalHistory.map((d, i) => (
                  <li key={i}>{d}</li>
                ))}
              </ul>
            </div>
          )}

          {/* On examination */}
          {data.onExamination.length > 0 && (
            <div {...sec("oe")} style={{ borderBottom: "1px solid #e5e7eb", padding: "12px" }}>
              <div style={{ fontSize: "11px", fontWeight: 700, color: "#4b5563", textTransform: "uppercase", marginBottom: "4px" }}>
                ON EXAMINATION
              </div>
              <ul style={{ fontSize: "11px", color: "#374151", margin: 0, padding: 0, listStyle: "none" }}>
                {data.onExamination.map((f, i) => (
                  <li key={i}>{f}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Investigation report (tests with a result) and newly ordered tests */}
          {[
            { title: "INVESTIGATION REPORT", items: data.investigations.filter((inv) => inv.result?.trim()) },
            { title: "INVESTIGATION", items: data.investigations.filter((inv) => !inv.result?.trim()) },
          ]
            .filter((group) => group.items.length > 0)
            .map((group) => (
              <div key={group.title} {...sec("investigations")} style={{ borderBottom: "1px solid #e5e7eb", padding: "12px" }}>
                <div style={{ fontSize: "11px", fontWeight: 700, color: "#4b5563", textTransform: "uppercase", marginBottom: "4px" }}>
                  {group.title}
                </div>
                <ul style={{ fontSize: "11px", color: "#374151", margin: 0, padding: 0, listStyle: "none" }}>
                  {group.items.map((inv, i) => {
                    const result = inv.result?.trim() && (
                      <span style={{ display: "block", color: "#111827", whiteSpace: "pre-wrap" }}>
                        <span style={{ color: "#6b7280" }}>Finding: </span>
                        {inv.result.trim()}
                      </span>
                    );
                    if (inv.teeth.length > 0) {
                      const cross = teethToCross(inv.teeth);
                      return (
                        <li key={i} style={{ display: "flex", alignItems: "center", gap: "8px", margin: "4px 0" }}>
                          <TeethCross ult={cross.ult} urt={cross.urt} llt={cross.llt} lrt={cross.lrt} size="sm" />
                          <span>
                            {inv.name}
                            <span style={{ display: "block", fontSize: "10px", color: "#6b7280" }}>
                              {inv.teeth.join(", ")}
                            </span>
                            {result}
                          </span>
                        </li>
                      );
                    }
                    return (
                      <li key={i} style={{ margin: "2px 0" }}>
                        {inv.region ? `${inv.name} (${inv.region})` : inv.name}
                        {result}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}

          {/* Diagnosis with teeth cross */}
          {data.treatmentPlans.filter(tp => tp.dental_diagnosis?.trim() && hasValidTeeth(tp)).length > 0 && (
            <div style={{ borderBottom: "1px solid #e5e7eb", padding: "12px" }}>
              <div style={{ fontSize: "11px", fontWeight: 700, color: "#4b5563", textTransform: "uppercase", marginBottom: "8px" }}>
                DIAGNOSIS
              </div>
              <div>
                {groupRecordsByTeeth(
                  data.treatmentPlans.filter(tp => tp.dental_diagnosis?.trim() && hasValidTeeth(tp))
                ).map((group, i) => (
                  <div key={i} style={{ marginBottom: "12px" }}>
                    <TeethCross ult={group.teeth.ult} urt={group.teeth.urt} llt={group.teeth.llt} lrt={group.teeth.lrt} size="sm" />
                    <div style={{ fontSize: "11px", color: "#374151", marginTop: "4px" }}>
                      {group.items.map(item => item.dental_diagnosis).join(", ")}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Treatment Plan with teeth cross */}
          {data.treatmentPlans.filter(tp => tp.treatment_plan?.trim() && hasValidTeeth(tp)).length > 0 && (
            <div style={{ padding: "12px" }}>
              <div style={{ fontSize: "11px", fontWeight: 700, color: "#4b5563", textTransform: "uppercase", marginBottom: "8px" }}>
                TREATMENT PLAN
              </div>
              <div>
                {groupRecordsByTeeth(
                  data.treatmentPlans.filter(tp => tp.treatment_plan?.trim() && hasValidTeeth(tp))
                ).map((group, i) => (
                  <div key={i} style={{ marginBottom: "12px" }}>
                    <TeethCross ult={group.teeth.ult} urt={group.teeth.urt} llt={group.teeth.llt} lrt={group.teeth.lrt} size="sm" />
                    <div style={{ fontSize: "11px", color: "#374151", marginTop: "4px" }}>
                      {group.items
                        .map((item) => {
                          const note = item.treatment_items?.[0]?.note;
                          return note ? `${item.treatment_plan} (${note})` : item.treatment_plan;
                        })
                        .join(", ")}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT: Prescription content (Rx + medicines + advices) */}
        <div style={{ flex: 1, padding: "24px" }}>
          {/* Rx Symbol + Medicines */}
          <div {...sec("medicines")}>
            {/* Rx Symbol */}
            <div style={{ fontSize: "40px", fontFamily: "serif", fontStyle: "italic", color: "#1f2937", marginBottom: "16px" }}>
              R<sub>x</sub>
            </div>

            {/* Medicines list - indented under Rx */}
            <div style={{ paddingLeft: "16px" }}>
              {medicines.length === 0 ? (
                <p className="text-sm text-slate-400 italic">
                  No medicines prescribed
                </p>
              ) : (
                <table style={{ width: "100%", fontSize: "13px", borderCollapse: "collapse" }}>
                  <tbody>
                    {medicines.map((med, i) => (
                      <tr key={i} style={{ verticalAlign: "top" }} className={i >= data.medicines.length ? "rx-draft no-print" : undefined}>
                        <td style={{ padding: "6px 12px 6px 0", whiteSpace: "nowrap" }}>
                          <span style={{ color: "#374151" }}>
                            <span style={{ color: "#6b7280" }}>{i + 1}. </span>
                            {med.dosage_type && (
                              <span style={{ color: "#6b7280" }}>{med.dosage_type} </span>
                            )}
                            {med.name}
                            {i >= data.medicines.length && <span className="rx-draft-tag">adding…</span>}
                          </span>
                        </td>
                        <td style={{ padding: "6px 12px", whiteSpace: "nowrap", fontFamily: usesBangla(med) ? "inherit" : "monospace", color: "#374151" }}>
                          {isTapered(med) ? (
                            taperSteps(med).map((step, j, all) => {
                              const bn = usesBangla(med);
                              const dose = bn ? toBanglaDigits(step.dose) : step.dose;
                              return (
                                <div key={j}>
                                  {dose}
                                  {step.duration && ` — ${step.duration}`}
                                  {j < all.length - 1 && (bn ? ", তারপর" : ", then")}
                                </div>
                              );
                            })
                          ) : (
                            med.dose
                          )}
                        </td>
                        <td style={{ padding: "6px 12px", color: "#4b5563" }}>
                          {med.meal?.trim() && `(${formatMeal(med.meal)})`}
                          {med.others_instruction && ` ${med.others_instruction}`}
                        </td>
                        <td style={{ padding: "6px 0 6px 12px", whiteSpace: "nowrap", color: "#374151", textAlign: "right" }}>
                          {isTapered(med) ? taperTotal(med) : med.duration}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {/* Advices / Suggestions */}
          {data.suggestions.length > 0 && (
            <div {...sec("advice", "mt-8")}>
              <h3 className="text-base font-bold text-slate-800 mb-2">Advices</h3>
              <ul className="list-disc list-inside text-sm text-slate-700 space-y-1">
                {data.suggestions.map((s, i) => (
                  <li key={i}>{s.name}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Special note */}
          {data.specialNote.trim() && (
            <div {...sec("note")} style={{ marginTop: "20px", border: "1px solid #d1d5db", borderRadius: "6px", padding: "10px 12px" }}>
              <div style={{ fontSize: "11px", fontWeight: 700, color: "#4b5563", textTransform: "uppercase", marginBottom: "4px" }}>
                Special Note
              </div>
              <p style={{ fontSize: "13px", color: "#1f2937", margin: 0, whiteSpace: "pre-wrap" }}>{data.specialNote.trim()}</p>
            </div>
          )}

          {/* Referral */}
          {hasReferral(data.referral) && (
            <div {...sec("referral")} style={{ marginTop: "16px", fontSize: "13px", color: "#374151" }}>
              <span style={{ fontWeight: 700, color: "#1f2937" }}>Referred to: </span>
              {formatReferralTarget(data.referral)}
              {data.referral.reason.trim() && (
                <div style={{ marginTop: "2px", whiteSpace: "pre-wrap" }}>
                  <span style={{ color: "#6b7280" }}>Reason: </span>
                  {data.referral.reason.trim()}
                </div>
              )}
            </div>
          )}

          {/* Next visit */}
          {data.nextVisitDate && (
            <div {...sec("nextVisit", "mt-4")}>
              <span className="text-sm font-bold text-slate-800">Next Visit: </span>
              <span className="text-sm text-slate-700">
                {formatDate(data.nextVisitDate)}
              </span>
            </div>
          )}

          {/* Doctor signature (bottom right) */}
          <div className="mt-8 flex justify-end">
            <div className="text-center">
              <div className="border-t border-slate-400 pt-2 px-12">
                <p className="font-medium text-slate-800">{doctor.name}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
      </div>
  );
}
