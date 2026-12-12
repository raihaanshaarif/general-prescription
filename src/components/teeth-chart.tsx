"use client";
import Image from "next/image";
import { useEffect, useRef } from "react";
import clsx from "clsx";
import type { ToothMark } from "@/lib/tooth-history";
import { UPPER_TEETH, LOWER_TEETH, toothImageSrc, overlayImageSrc } from "@/lib/teeth";

interface Props {
  selected:   Set<string>;
  conditions: Record<string, string[]>;
  diagnosisConditions?: Record<string, string[]>;
  /** Work from earlier visits, drawn like today's conditions (see src/lib/tooth-history.ts) */
  historyConditions?: Record<string, string[]>;
  /** Small status tag per tooth */
  marks?: Record<string, ToothMark>;
  onToggle:   (num: number) => void;
}

const MARK_STYLE: Record<ToothMark["kind"], string> = {
  completed: "bg-[#2f73c4]",
  in_progress: "bg-[#d18612]",
  planned: "bg-[#6d49c9]",
  finding: "bg-slate-500",
  today: "bg-primary-600",
};

interface TeethSelection {
  ult: number[];
  urt: number[];
  llt: number[];
  lrt: number[];
}

// Primary teeth labels (FDI notation: 51-55 upper right, 61-65 upper left, 71-75 lower left, 81-85 lower right)
const PRIMARY_LABELS = ["51", "52", "53", "54", "55", "61", "62", "63", "64", "65", "71", "72", "73", "74", "75", "81", "82", "83", "84", "85"];

/* Which CSS class maps to which overlay folder */
const OVERLAY_MAP: Record<string, string> = {
  "Root":             "root",
  "Root Canal Treatment": "root",
  "Root Canal Treatment - 1 Root": "root",
  "Root Canal Treatment - 2 Root": "root",
  "Root Canal Treatment - 3 Root": "root",
  "Root Canal Re-Treatment": "root",
  "Root Post":        "root-post",
  "Post":             "root-post",
  "Parapulpal Pin":   "root_parapulpal_pin",
  "Crown":            "crown",
  "Veneer":           "veneer",
  "Veneer Preparation": "veneer",
  "Telescopic Crown": "telescopic_crown",
  "Filing":           "telescopic_crown",
  "Bridge":           "bridge",
  "Dentures":         "dentures",
  "Temporary Bridge": "bridge",
  "Temporary Crown":  "crown",
  "Overdenture":      "dentures",
  "Overdentures":     "dentures",
  "Preci-Vertix":     "dentures",
  "Extraction":       "extraction",
  "Surgical Extraction": "extraction",
  "Remove Existing Implant": "extraction",
  "Prosthesis Removal": "telescopic_crown",
  "Filling":          "filling",
  "Temporary Filling": "filling",
  "Medicated Filling": "filling",
  "Onlay":            "onlay",
  "Inlay Preparation": "onlay",
  "Onlay Preparation": "onlay",
  "Discolored":       "crown",
  "Fractured":        "fractured",
  "Worn":             "worn",
  "Impacted":         "impacted",
  "Missing":          "missing",
  "Caries":           "caries",
  "Filed":            "filed",
};

function ToothCell({ num, selected, conditions: todayConditions, diagnosisConditions, historyConditions, mark, onToggle, lower }: {
  num:        number;
  selected:   boolean;
  conditions: string[];
  diagnosisConditions?: string[];
  historyConditions?: string[];
  mark?:      ToothMark;
  onToggle:   (n: number) => void;
  lower?:     boolean;
}) {
  // Earlier work is drawn with the same overlays as today's; only today's tints the cell
  const conditions = historyConditions?.length
    ? [...historyConditions.filter((c) => !todayConditions.includes(c)), ...todayConditions]
    : todayConditions;
  const hasImplant  = conditions.includes("Implant") || conditions.includes("Implant + Abutment");
  const hasExtraction = conditions.includes("Extraction");
  const hasProsthesisRemoval = conditions.includes("Prosthesis Removal");
  const hasAbutment = conditions.includes("Abutment") || conditions.includes("Abulment") || conditions.includes("Implant + Abutment") || conditions.includes("Implant (One-Phase)");
  const implantVariants = new Set([
    "Implant",
    "Implant + Abutment",
    "Implant (One-Phase)",
    "Healing Screw",
    "Gingiva Former",
  ]);
  const implantGreyVariants = new Set([
    "Abutment",
    "Abulment",
    "Healing Screw",
    "Gingiva Former",
  ]);
  const hasImplantVariant = conditions.some((c) => implantVariants.has(c));
  const needsImplantGhost = conditions.some((c) => implantGreyVariants.has(c));
  const hideBaseForImplant = conditions.some((c) => [
    "Implant",
    "Implant + Abutment",
    "Implant (One-Phase)",
    "Healing Screw",
    "Gingiva Former",
  ].includes(c));
  const diagnosisImplantVariants = new Set([
    "Implant",
    "Implant + Abutment",
    "Implant (One-Phase)",
    "Healing Screw",
    "Gingiva Former",
  ]);
  const diagnosisExtractionVariants = new Set([
    "Extraction",
    "Surgical Extraction",
    "Remove Existing Implant",
  ]);
  const hideBaseForDiagnosisImplant = (diagnosisConditions || []).some((c) => diagnosisImplantVariants.has(c));
  const hasDiagnosisExtraction = (diagnosisConditions || []).some((c) => diagnosisExtractionVariants.has(c));
  const hasAmalgam  = conditions.includes("Filled (amalgam)");
  const hasComposite= conditions.includes("Filled (composite)") || conditions.includes("Inlay");
  const hasFilling  = hasAmalgam || hasComposite;
  const fillingTypes = new Set(["Filling", "Temporary Filling", "Medicated Filling"]);
  const hasNewFilling = conditions.some(c => fillingTypes.has(c));
  const hasMedicatedFilling = conditions.includes("Medicated Filling");
  const onlayTypes = new Set(["Onlay", "Inlay Preparation", "Onlay Preparation"]);
  const hasOnlay = conditions.some(c => onlayTypes.has(c));
  const isPreparation = conditions.some(c => c.includes("Preparation"));
  const temporaryProsthesis = new Set(["Temporary Bridge", "Temporary Crown"]);
  const diagnosisOverlays = (diagnosisConditions || []).filter(
    (c) => OVERLAY_MAP[c] && !conditions.includes(c)
  );
  const hasDiagnosisImplant = (diagnosisConditions || []).includes("Implant")
    || (diagnosisConditions || []).includes("Implant + Abutment");
  const hasDiagnosisAbutment = (diagnosisConditions || []).includes("Abutment")
    || (diagnosisConditions || []).includes("Implant + Abutment");
  const hasDiagnosisFilling = (diagnosisConditions || []).includes("Filled (amalgam)")
    || (diagnosisConditions || []).includes("Filled (composite)")
    || (diagnosisConditions || []).includes("Inlay");

  return (
    <div
      className={clsx(
        "tooth-cell relative flex flex-col items-center cursor-pointer px-[1px] py-[2px] rounded transition-colors min-w-0 flex-1",
        lower && "flex-col-reverse",
        selected       ? "bg-primary-100"  : "",
        !selected && todayConditions.length > 0 ? "bg-primary-50" : "",
        !selected && todayConditions.length === 0 ? "hover:bg-[#f0f8ff]" : "hover:bg-primary-100"
      )}
      onClick={() => onToggle(num)}
    >
      {/* Base image */}
      <div className="relative w-full flex justify-center">
        <Image
          src={toothImageSrc(num)}
          alt={`tooth-${num}`}
          width={72}
          height={119}
          className={clsx(
            "tooth-base w-full max-w-[72px] h-auto object-contain block",
            (hideBaseForImplant || hasExtraction || hideBaseForDiagnosisImplant || hasDiagnosisExtraction) && "opacity-0"
          )}
          unoptimized
        />
        {/* Implant */}
        {(hasImplant || hasImplantVariant || needsImplantGhost) && (
          <img
            src={overlayImageSrc("implant", num)}
            className="overlay-implant absolute inset-0 w-full h-full object-contain"
            style={needsImplantGhost ? { filter: "grayscale(1) brightness(0.9)" } : undefined}
            alt="implant"
          />
        )}
        {/* Abutment */}
        {hasAbutment && (
          <img src={overlayImageSrc("abutment", num)} className="overlay-abutment absolute inset-0 w-full h-full object-contain" alt="abutment" />
        )}
        {/* Implant Bar */}
        {conditions.includes("Bar") && (
          <img src={overlayImageSrc("implant_bar", num)} className="overlay-implant-bar absolute inset-0 w-full h-full object-contain" alt="implant-bar" />
        )}
        {/* Filling */}
        {hasFilling && (
          <img
            src={overlayImageSrc("filling", num)}
            className={clsx("overlay-filling absolute inset-0 w-full h-full object-contain", hasAmalgam ? "amalgam" : "composite")}
            alt="filling"
          />
        )}
        {/* New Filling Types with Green Overlay */}
        {hasNewFilling && (
          <img
            src={overlayImageSrc("filling", num)}
            className={clsx(
              "overlay-new-filling absolute inset-0 w-full h-full object-contain",
              hasMedicatedFilling ? "mix-blend-mode-multiply" : "mix-blend-mode-lighten"
            )}
            style={{
              filter: hasMedicatedFilling ? "hue-rotate(120deg) saturate(1.5) brightness(0.9)" : "hue-rotate(120deg) saturate(1.2) brightness(1.1)",
            }}
            alt="new-filling"
          />
        )}
        {/* Onlay */}
        {hasOnlay && (
          <>
            <img
              src={overlayImageSrc("onlay", num)}
              className="overlay-onlay absolute inset-0 w-full h-full object-contain"
              alt="onlay"
            />
            {/* Grey overlay for preparation types */}
            {isPreparation && <div className="absolute inset-0 w-full h-full bg-slate-500/40" />}
          </>
        )}
        {/* Temporary Bridge / Crown with yellow saturation */}
        {conditions.filter(c => temporaryProsthesis.has(c)).map((c) => (
          <img
            key={c}
            src={overlayImageSrc(OVERLAY_MAP[c], num)}
            className={`overlay-${c.toLowerCase().replace(/\s+/g,"-").replace(/[()]/g,"")} absolute inset-0 w-full h-full object-contain`}
            style={{ filter: "hue-rotate(35deg) saturate(2) brightness(1.05)" }}
            alt={c}
          />
        ))}
        {/* Veneer Preparation (black saturated) */}
        {conditions.includes("Veneer Preparation") && (
          <img
            src={overlayImageSrc("veneer", num)}
            className="overlay-veneer-prep absolute inset-0 w-full h-full object-contain"
            style={{ filter: "grayscale(1) brightness(0.4)" }}
            alt="Veneer Preparation"
          />
        )}
        {/* Diagnosis overlays (black, transparent) */}
        {hasDiagnosisImplant && (
          <img
            src={overlayImageSrc("implant", num)}
            className="overlay-diagnosis-implant absolute inset-0 w-full h-full object-contain"
            style={{ filter: "grayscale(1) brightness(0.2)", opacity: 0.45 }}
            alt="Diagnosis Implant"
          />
        )}
        {hasDiagnosisAbutment && (
          <img
            src={overlayImageSrc("abutment", num)}
            className="overlay-diagnosis-abutment absolute inset-0 w-full h-full object-contain"
            style={{ filter: "grayscale(1) brightness(0.2)", opacity: 0.45 }}
            alt="Diagnosis Abutment"
          />
        )}
        {hasDiagnosisFilling && (
          <img
            src={overlayImageSrc("filling", num)}
            className="overlay-diagnosis-filling absolute inset-0 w-full h-full object-contain"
            style={{ filter: "grayscale(1) brightness(0.2)", opacity: 0.45 }}
            alt="Diagnosis Filling"
          />
        )}
        {/* Diagnosis overlays (black, transparent) */}
        {diagnosisOverlays.map((c) => (
          <img
            key={`diag-${c}`}
            src={overlayImageSrc(OVERLAY_MAP[c], num)}
            className={`overlay-diagnosis-${c.toLowerCase().replace(/\s+/g,"-").replace(/[()]/g,"")} absolute inset-0 w-full h-full object-contain`}
            style={{ filter: "grayscale(1) brightness(0.2)", opacity: 0.45 }}
            alt={`Diagnosis ${c}`}
          />
        ))}
        {/* Single-overlay conditions */}
        {conditions.filter(c => OVERLAY_MAP[c] && c !== "Discolored").map(c => (
          !["Implant","Implant + Abutment","Implant (One-Phase)","Healing Screw","Gingiva Former","Abutment","Abulment","Bar","Filled (amalgam)","Filled (composite)","Inlay","Filling","Temporary Filling","Medicated Filling","Onlay","Inlay Preparation","Onlay Preparation","Temporary Bridge","Temporary Crown","Veneer Preparation"].includes(c) &&
          !(hasImplant && ["Root","Root Post","Parapulpal Pin"].includes(c)) && (
            <img
              key={c}
              src={overlayImageSrc(OVERLAY_MAP[c], num)}
              className={`overlay-${c.toLowerCase().replace(/\s+/g,"-").replace(/[()]/g,"")} absolute inset-0 w-full h-full object-contain`}
              alt={c}
            />
          )
        ))}
        {/* Discolored (uses crown image with filter) */}
        {conditions.includes("Discolored") && (
          <img
            src={overlayImageSrc("crown", num)}
            className="overlay-discolored absolute inset-0 w-full h-full object-contain"
            alt="discolored"
          />
        )}
      </div>

      {/* Number */}
      <div className={clsx(
        "tooth-num text-[10px] font-medium leading-none",
        lower ? "mb-1" : "mt-1",
        selected
          ? "bg-primary-600 text-white rounded-full w-[18px] h-[18px] flex items-center justify-center text-[9px] font-bold"
          : "text-[#718096]"
      )}>
        {num}
      </div>
      {mark && (
        <span
          className={clsx(
            "pointer-events-none absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded px-1 text-[9px] font-bold leading-[13px] text-white",
            MARK_STYLE[mark.kind],
            lower ? "-bottom-[17px]" : "-top-[17px]"
          )}
        >
          {mark.label}
        </span>
      )}
    </div>
  );
}

export function TeethChart({ selected, conditions, diagnosisConditions, historyConditions, marks, onToggle }: Props) {
  return (
    <div className={clsx("bg-white border border-slate-200 rounded-[6px] px-4 flex flex-col gap-2", marks ? "pt-7 pb-8" : "pt-3 pb-5")}>
      {/* Upper row */}
      <div className="flex gap-[2px] items-end w-full">
        {UPPER_TEETH.map(n => (
          <ToothCell
            key={n} num={n}
            selected={selected.has(String(n))}
            conditions={conditions[String(n)] || []}
            diagnosisConditions={diagnosisConditions?.[String(n)] || []}
            historyConditions={historyConditions?.[String(n)]}
            mark={marks?.[String(n)]}
            onToggle={onToggle}
          />
        ))}
      </div>
      {/* Lower row */}
      <div className="flex gap-[2px] items-start w-full">
        {LOWER_TEETH.map(n => (
          <ToothCell
            key={n} num={n} lower
            selected={selected.has(String(n))}
            conditions={conditions[String(n)] || []}
            diagnosisConditions={diagnosisConditions?.[String(n)] || []}
            historyConditions={historyConditions?.[String(n)]}
            mark={marks?.[String(n)]}
            onToggle={onToggle}
          />
        ))}
      </div>
    </div>
  );
}

export default TeethChart;

export function formatTeethSelection(
  selection: TeethSelection,
  teethType: "Permanent" | "Primary" = "Permanent"
): { ult: string; urt: string; llt: string; lrt: string } {
  const labelFor = (n: number) =>
    teethType === "Permanent" ? n.toString() : PRIMARY_LABELS[n - 1];

  return {
    ult: selection.ult.map(labelFor).join(", "),
    urt: selection.urt.map(labelFor).join(", "),
    llt: selection.llt.map(labelFor).join(", "),
    lrt: selection.lrt.map(labelFor).join(", "),
  };
}
