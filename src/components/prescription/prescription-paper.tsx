"use client";

import type { CSSProperties, ReactNode, RefObject } from "react";
import { formatDate } from "@/lib/utils";
import { sanitizeHtml } from "@/lib/sanitize-html";
import { isTapered, taperSteps, taperTotal, toBanglaDigits, usesBangla } from "@/lib/medicine-taper";
import { VITAL_FIELDS, bmi, formatMeal, formatReferralTarget, hasReferral } from "@/lib/prescription-extras";
import type { Medicine, PrescriptionData } from "@/lib/types";

/** Parts of the paper that can be clicked to jump to their field in the editor. */
export type RxSection =
  | "cc"
  | "medical"
  | "diagnosis"
  | "oe"
  | "vitals"
  | "investigations"
  | "medicines"
  | "advice"
  | "note"
  | "referral"
  | "nextVisit";

interface Props {
  patient: { id: number; patientNo: number; name: string; gender: string; phone: string; bloodGroup: string; age: number | null; ageText?: string };
  doctor: { name: string; designation: string; signature?: string | null };
  appointment: { id: number; datetime: string };
  data: PrescriptionData;
  settings: {
    printHeader: string;
    printHeaderLeft: string;
    printHeaderRight: string;
    printHeaderDisabled: boolean;
    printHeaderHeight: number;
    /** Chamber address, visiting hours and phone, printed along the bottom. */
    printFooter?: string;
  };
  /** A medicine still being typed in the editor; shown faded on screen, never printed. */
  draftMedicine?: Medicine | null;
  /** Section being edited, highlighted on screen. */
  activeSection?: RxSection | null;
  onSectionClick?: (section: RxSection) => void;
  paperRef?: RefObject<HTMLDivElement | null>;
  paperStyle?: CSSProperties;
  /** QR code (image data URL) that opens this prescription online, with a line under it. */
  qr?: { src: string; note: string } | null;
}

// Laid out like a Bangladeshi chamber pad: doctor header, one patient line, a narrow left
// column of findings (C/C, H/O, O/E, Investigations, Dx), the Rx on the right, chamber details along the bottom.
const INK = "#111827";
const MUTED = "#4b5563";
const ACCENT = "#12395b";
const RULE = "#cbd5e1";
const BANGLA = /[ঀ-৿]/;
const head: CSSProperties = { fontSize: "11.5px", fontWeight: 700, color: ACCENT, borderBottom: `1px solid ${RULE}`, paddingBottom: "1px", marginBottom: "3px" };
const list: CSSProperties = { fontSize: "11.5px", lineHeight: 1.45, color: INK, margin: 0, padding: 0, listStyle: "none" };
// Bullet with the wrapped lines indented under the text
const item: CSSProperties = { paddingLeft: "9px", textIndent: "-9px" };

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
  qr,
}: Props) {
  const medicines = draftMedicine?.name.trim() ? [...data.medicines, draftMedicine] : data.medicines;

  const sec = (id: RxSection, extra = "") => ({
    "data-rx-section": id,
    className: `${extra} rx-section${activeSection === id ? " rx-section-active" : ""}${onSectionClick ? " rx-section-clickable" : ""}`,
    onClick: onSectionClick ? () => onSectionClick(id) : undefined,
    title: onSectionClick ? "Click to edit" : undefined,
  });

  // Bangla doses or advice: print the fixed words on the right in Bangla too
  const bn = data.suggestions.some((s) => BANGLA.test(s.name)) || data.medicines.some(usesBangla);

  const block = (id: RxSection, title: string | null, children: ReactNode, key?: string) => (
    <div key={key} {...sec(id)} style={{ padding: title ? "7px 12px 3px 16px" : "0 12px 3px 16px" }}>
      {title && <div style={head}>{title}</div>}
      {children}
    </div>
  );
  const bullets = (items: string[]) => (
    <ul style={list}>
      {items.map((t, i) => (
        <li key={i} style={item}>• {t}</li>
      ))}
    </ul>
  );
  const field = (label: string, value: ReactNode) => (
    <span>
      <span style={{ color: MUTED }}>{label}: </span>
      <span style={{ fontWeight: 600 }}>{value}</span>
    </span>
  );
  // Weight prints on the patient line (children are dosed by it), the other vitals under O/E
  const weight = data.vitals.weight.trim();
  const vitalRows = VITAL_FIELDS.filter((f) => f.key !== "weight" && data.vitals[f.key].trim());
  const vitals = vitalRows.length > 0;
  const bodyMass = bmi(data.vitals.weight, data.vitals.height);

  return (
      <div ref={paperRef} className="prescription-paper rx-paper overflow-hidden rounded-lg border border-slate-200 bg-white text-slate-900 shadow-elevated" style={paperStyle}>
        {/* Header: the doctor's own left and right blocks, or blank space for a pre-printed pad */}
        {settings.printHeaderDisabled ? (
          <div style={{ height: `${settings.printHeaderHeight}px`, borderBottom: `2px solid ${ACCENT}` }}></div>
        ) : (
        <div style={{ borderBottom: `2px solid ${ACCENT}`, padding: "14px 20px 10px" }}>
          {(settings.printHeaderLeft || settings.printHeaderRight) ? (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "24px" }}>
              <div
                className="text-[12.5px] leading-snug [&_strong]:font-bold [&_p]:my-0 [&>p:first-child]:text-[17px] [&>p:first-child]:text-[#12395b]"
                dangerouslySetInnerHTML={{ __html: sanitizeHtml(settings.printHeaderLeft) }}
              />
              <div
                className="text-[12.5px] leading-snug text-right [&_strong]:font-bold [&_p]:my-0 [&>p:first-child]:text-[17px] [&>p:first-child]:text-[#12395b]"
                dangerouslySetInnerHTML={{ __html: sanitizeHtml(settings.printHeaderRight) }}
              />
            </div>
          ) : settings.printHeader ? (
            <div dangerouslySetInnerHTML={{ __html: sanitizeHtml(settings.printHeader) }} />
          ) : (
            <div>
              <p style={{ fontSize: "18px", fontWeight: 700, color: ACCENT, margin: 0 }}>{doctor.name}</p>
              {doctor.designation && <p style={{ fontSize: "12px", color: MUTED, margin: "1px 0 0" }}>{doctor.designation}</p>}
            </div>
          )}
        </div>
        )}

        {/* Patient line */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: "2px 18px", borderBottom: `1px solid ${ACCENT}`, padding: "5px 20px", fontSize: "12px", color: INK }}>
          {/* Who the patient is on the left; the rest pushed to the right */}
          {field("Name", patient.name)}
          {field("ID", patient.patientNo)}
          {patient.phone && field("Mobile", patient.phone)}
          <span style={{ flex: 1 }} />
          {field("Age", patient.ageText || (patient.age != null ? `${patient.age} Y` : "—"))}
          {field("Sex", patient.gender || "—")}
          {weight && field("Wt", `${weight} kg`)}
          {patient.bloodGroup && field("Blood", patient.bloodGroup)}
          {field("Date", formatDate(appointment.datetime))}
        </div>

      <div style={{ display: "flex", width: "100%", flex: 1 }}>
        {/* LEFT: findings */}
        <div style={{ width: "215px", minWidth: "215px", borderRight: `1px solid ${RULE}`, paddingBottom: "8px" }}>
          {data.chiefComplaints.length > 0 && block("cc", "C/C", bullets(data.chiefComplaints))}
          {data.medicalHistory.length > 0 && block("medical", "H/O", bullets(data.medicalHistory))}
          {vitals &&
            block(
              "vitals",
              "O/E",
              <ul style={list}>
                {vitalRows.map((f) => (
                  <li key={f.key}>
                    <span style={{ color: MUTED }}>{f.label}: </span>
                    {data.vitals[f.key].trim()} {f.unit}
                  </li>
                ))}
                {bodyMass && (
                  <li>
                    <span style={{ color: MUTED }}>BMI: </span>
                    {bodyMass.value}
                  </li>
                )}
              </ul>
            )}
          {data.onExamination.length > 0 && block("oe", vitals ? null : "O/E", bullets(data.onExamination))}

          {/* Reports brought in (tests with a result), then tests advised */}
          {[
            { title: "Investigation Reports", items: data.investigations.filter((inv) => inv.result?.trim()) },
            { title: "Investigations", items: data.investigations.filter((inv) => !inv.result?.trim() && !inv.dismissed) },
          ]
            .filter((group) => group.items.length > 0)
            .map((group) =>
              block(
                "investigations",
                group.title,
                <ul style={list}>
                  {group.items.map((inv, i) => (
                    <li key={i} style={item}>
                      • {inv.name}
                      {inv.result?.trim() && <span style={{ whiteSpace: "pre-wrap", color: MUTED }}>: {inv.result.trim()}</span>}
                    </li>
                  ))}
                </ul>,
                group.title
              )
            )}

          {data.diagnosis.length > 0 && block("diagnosis", "Dx", bullets(data.diagnosis))}
        </div>

        {/* RIGHT: Rx, advice, signature */}
        <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: "10px 20px 12px 18px" }}>
          <div {...sec("medicines")}>
            <div style={{ fontSize: "28px", lineHeight: 1, fontFamily: "Georgia, serif", fontStyle: "italic", color: ACCENT, marginBottom: "8px" }}>
              R<sub style={{ fontSize: "17px" }}>x</sub>
            </div>

            {medicines.length === 0 ? (
              <p className="text-sm text-slate-400 italic">No medicines prescribed</p>
            ) : (
              <ol style={{ margin: 0, padding: 0, listStyle: "none" }}>
                {medicines.map((med, i) => {
                  const draft = i >= data.medicines.length;
                  const medBn = usesBangla(med);
                  const tapered = isTapered(med);
                  const meal = med.meal?.trim() ? formatMeal(med.meal) : "";
                  // One line under the name: dose — meal — how long
                  const line = (tapered ? [meal, taperTotal(med)] : [med.dose?.trim(), meal, med.duration?.trim()]).filter(Boolean).join("  —  ");
                  return (
                    <li key={i} className={draft ? "rx-draft no-print" : undefined} style={{ marginBottom: "7px", breakInside: "avoid" }}>
                      <div style={{ fontSize: "13.5px", fontWeight: 600, color: INK }}>
                        <span style={{ display: "inline-block", width: "20px", fontWeight: 400, color: MUTED }}>{i + 1}.</span>
                        {med.dosage_type && <span style={{ fontWeight: 400 }}>{med.dosage_type} </span>}
                        {med.name}
                        {draft && <span className="rx-draft-tag">adding…</span>}
                      </div>
                      <div style={{ paddingLeft: "20px", fontSize: "12.5px", lineHeight: 1.45, color: "#1f2937" }}>
                        {tapered &&
                          taperSteps(med).map((step, j, all) => (
                            <div key={j}>
                              {medBn ? toBanglaDigits(step.dose) : step.dose}
                              {step.duration && `  —  ${step.duration}`}
                              {j < all.length - 1 && (medBn ? ", তারপর" : ", then")}
                            </div>
                          ))}
                        {line && <div>{line}</div>}
                        {med.others_instruction?.trim() && <div style={{ color: MUTED }}>{med.others_instruction.trim()}</div>}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>

          {data.suggestions.length > 0 && (
            <div {...sec("advice")} style={{ marginTop: "12px" }}>
              <div style={{ ...head, fontSize: "12.5px" }}>{bn ? "উপদেশ" : "Advice"}</div>
              <ul style={{ ...list, fontSize: "12.5px" }}>
                {data.suggestions.map((s, i) => (
                  <li key={i} style={item}>• {s.name}</li>
                ))}
              </ul>
            </div>
          )}

          {data.specialNote.trim() && (
            <div {...sec("note")} style={{ marginTop: "12px", border: `1px solid ${RULE}`, borderRadius: "4px", padding: "6px 10px" }}>
              <div style={{ fontSize: "11px", fontWeight: 700, color: ACCENT }}>Note</div>
              <p style={{ fontSize: "12.5px", color: INK, margin: 0, whiteSpace: "pre-wrap" }}>{data.specialNote.trim()}</p>
            </div>
          )}

          {hasReferral(data.referral) && (
            <div {...sec("referral")} style={{ marginTop: "10px", fontSize: "12.5px", color: INK }}>
              <span style={{ fontWeight: 700, color: ACCENT }}>Referred to: </span>
              {formatReferralTarget(data.referral)}
              {data.referral.reason.trim() && (
                <div style={{ whiteSpace: "pre-wrap" }}>
                  <span style={{ color: MUTED }}>Reason: </span>
                  {data.referral.reason.trim()}
                </div>
              )}
            </div>
          )}

          {data.nextVisitDate && (
            <div {...sec("nextVisit")} style={{ marginTop: "10px", fontSize: "12.5px", color: INK }}>
              <span style={{ fontWeight: 700, color: ACCENT }}>{bn ? "পরবর্তী সাক্ষাৎ: " : "Next visit: "}</span>
              {formatDate(data.nextVisitDate)}
            </div>
          )}

          {/* QR code (bottom left) and doctor signature (bottom right), kept at the foot of the page */}
          <div style={{ marginTop: "auto", paddingTop: "28px", display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
            {qr ? (
              <div style={{ textAlign: "center" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img data-rx-qr src={qr.src} alt="QR code to view this prescription online" width={72} height={72} style={{ margin: "0 auto" }} />
                <p style={{ fontSize: "9.5px", color: MUTED, margin: "2px 0 0" }}>{qr.note}</p>
              </div>
            ) : <span />}
            <div style={{ textAlign: "center" }}>
              {doctor.signature && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={doctor.signature} alt="Doctor's signature" style={{ display: "block", maxHeight: "46px", maxWidth: "160px", margin: "0 auto 2px" }} />
              )}
              <div style={{ borderTop: `1px solid ${MUTED}`, padding: "4px 28px 0", fontSize: "12.5px", fontWeight: 600, color: INK }}>
                {doctor.name}
              </div>
            </div>
          </div>
        </div>
      </div>

        {/* Chamber details; a pre-printed pad already carries them */}
        {settings.printFooter && !settings.printHeaderDisabled && (
          <div
            className="text-center text-[10.5px] leading-snug [&_p]:my-0"
            style={{ borderTop: `1.5px solid ${ACCENT}`, padding: "5px 20px", color: MUTED }}
            dangerouslySetInnerHTML={{ __html: sanitizeHtml(settings.printFooter) }}
          />
        )}
      </div>
  );
}
