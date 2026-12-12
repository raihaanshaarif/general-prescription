// FDI tooth numbers
export const UPPER_TEETH = [18,17,16,15,14,13,12,11, 21,22,23,24,25,26,27,28] as const;
export const LOWER_TEETH = [48,47,46,45,44,43,42,41, 31,32,33,34,35,36,37,38] as const;
export const ALL_TEETH   = [...UPPER_TEETH, ...LOWER_TEETH] as const;

export type ToothNum = typeof ALL_TEETH[number];

// Quadrant definitions — ordered inner→outer per row
export const QUADRANTS = {
  UR: { label: "UPPER RIGHT", teeth: [14,13,12,11, 18,17,16,15] as number[] },
  UL: { label: "UPPER LEFT",  teeth: [21,22,23,24, 25,26,27,28] as number[] },
  LR: { label: "LOWER RIGHT", teeth: [44,43,42,41, 48,47,46,45] as number[] },
  LL: { label: "LOWER LEFT",  teeth: [31,32,33,34, 35,36,37,38] as number[] },
} as const;

// Image paths (relative to /public)
export function toothImageSrc(num: number) {
  return `/images/0-${num}.png`;
}
export function overlayImageSrc(type: string, num: number) {
  return `/images/${type}/0-${num}.png`;
}

// Category → sub-options map
export const DIAGNOSIS_CATEGORIES: Record<string, string[]> = {
  Root:    ["Root", "Root Post", "Parapulpal Pin"],
  Implant: ["Implant", "Implant + Abutment"],
  Filling: ["Filled (amalgam)", "Filled (composite)", "Inlay"],
  Crown:   ["Crown", "Veneer"],
  Bridge:  ["Bridge", "Dentures"],
  Intact:  ["Discolored", "Worn", "Fractured", "Fractured Root", "Radix", "Root Resorption", "Mobility", "Necrosis"],
  Other:   ["Custom…", "Impacted", "Drifted (front)", "Drifted (back)", "Apical lesion", "Cyst", "Granuloma"],
  General: ["Bone Loss", "Plaque", "Malocclusion", "Bruxism signs", "Muscle disorder", "TMJ disorder", "Gingival Recession", "Periodontitis", "Gingivitis"],
  Missing: ["Missing"],
  Filed:   ["Filed"],
  Caries:  ["Caries"],
};

export const STATIC_DIAGNOSIS_OPTIONS = Array.from(
  new Set(Object.values(DIAGNOSIS_CATEGORIES).flat())
).sort((a, b) => a.localeCompare(b));

export const DIAGNOSIS_OPTIONS_WITH_CATEGORIES = Object.entries(DIAGNOSIS_CATEGORIES).flatMap(
  ([category, options]) =>
    options.map((name) => ({ name, category }))
);

export const TREATMENT_CATEGORIES: Record<string, string[]> = {
  extraction: ["Extraction", "Surgical Extraction", "Remove Existing Implant"],
  prosthesis: ["Bridge Removal", "Crown Removal"],
  filling:    ["Filling", "Temporary Filling", "Medicated Filling", "Inlay", "Onlay", "Inlay Preparation", "Onlay Preparation"],
  dentures:   ["Temporary Bridge", "Temporary Crown", "Overdenture", "Overdentures", "Preci-Vertix"],
  rootcanal:  ["Root Canal Treatment", "Root Canal Treatment - 1 Root", "Root Canal Treatment - 2 Root", "Root Canal Treatment - 3 Root", "Root Canal Re-Treatment", "Post", "Post Preparation", "Parapulpal Pin"],
  implant:    ["Implant", "Abutment", "Implant + Abutment", "Implant (One-Phase)", "Healing Screw", "Gingiva Former", "Bar", "Prosthetic Screw (Lateral)", "Prosthetic Screw"],
  crown:      ["Crown", "Veneer", "Veneer Preparation", "Telescopic Crown", "Filing"],
  bridge:     ["Bridge"],
  other:      [
    "Custom...",
    "Panoramic X-Ray",
    "Panaromic X-Ray",
    "Impression",
    "Sinus Lift",
    "IV Sedation",
    "Medical Pack",
    "Medical pack",
    "Clear Aligners",
    "Fixed Ceramic Braces",
    "Fixed Metal Braces",
    "Orthodontic Retainer",
    "Teeth Whitening - External Bleach",
    "Teeth Whitening - External Beech",
    "Teeth Whitening - Internal Bleach",
    "Teeth Whitening - Internal Bleech",
    "Dental Hygiene Treatment",
    "Prevention & Hygiene",
    "Prevention & Hyegiene",
    "Topical Fluoride",
    "Local X-Ray",
    "Core Build-Up",
    "Gingival Graft",
    "Gingivectomy",
    "Gingivetomy",
    "Pocket Reduction",
    "Scalling / Root Planning",
  ],
};

export const TREATMENT_CATEGORY_LABELS: Record<string, string> = {
  extraction: "Extraction",
  prosthesis: "Prosthesis Removal",
  filling:    "Filling",
  dentures:   "Dentures",
  rootcanal:  "Root Canal Treatment",
  implant:    "Implant",
  crown:      "Crown",
  bridge:     "Bridge",
  other:      "Other",
};

export const TREATMENT_OPTIONS_WITH_CATEGORIES = Object.entries(TREATMENT_CATEGORIES).flatMap(
  ([key, options]) =>
    options.map((name) => ({
      name,
      category: TREATMENT_CATEGORY_LABELS[key] ?? key,
    }))
);
