/**
 * Prescription Mappers
 * Converts between:
 * - PrescriptionData (API/DB format)
 * - DiagnosisState + TreatmentState (React hooks)
 */

import type {
  DiagnosisState,
  TreatmentState,
  PrescriptionData,
  DiagnosisRecord,
} from "./types";

// ==================== DIAGNOSIS RECORD ↔ TEETH SELECTION ====================

/**
 * Convert a single DiagnosisRecord to Set of tooth numbers
 * Example: { ult: "17,18", urt: "8,9" } → Set<"17", "18", "8", "9">
 */
export function diagnosisRecordToTeethSet(record: DiagnosisRecord): Set<string> {
  const teeth = new Set<string>();

  ([record.ult, record.urt, record.llt, record.lrt] as const).forEach(
    (quadrant) => {
      if (quadrant?.trim()) {
        quadrant
          .split(",")
          .map((n) => n.trim())
          .filter(Boolean)
          .forEach((n) => teeth.add(n));
      }
    }
  );

  return teeth;
}

/**
 * Convert Set of tooth numbers back to DiagnosisRecord quadrant format
 * Example: Set<"17", "18", "8", "9"> → { ult: "17,18", urt: "8,9", llt: "", lrt: "" }
 */
export function teethSetToDiagnosisRecord(
  teeth: Set<string>,
  diagnosis: string,
  treatment: string
): DiagnosisRecord {
  const allTeeth = Array.from(teeth).map(Number).sort((a, b) => a - b);

  // FDI numbering: UR=11-18, UL=21-28, LL=31-38, LR=41-48
  const urt = allTeeth.filter((n) => n >= 11 && n <= 18).join(",");  // Upper Right
  const ult = allTeeth.filter((n) => n >= 21 && n <= 28).join(",");  // Upper Left
  const llt = allTeeth.filter((n) => n >= 31 && n <= 38).join(",");  // Lower Left
  const lrt = allTeeth.filter((n) => n >= 41 && n <= 48).join(",");  // Lower Right

  return { ult, urt, llt, lrt, dental_diagnosis: diagnosis, treatment_plan: treatment };
}

// ==================== PRESCRIPTION DATA → STATE HOOKS ====================

/**
 * Initialize DiagnosisState from PrescriptionData
 * Used on component mount to populate diagnosis tab
 * Only loads records with dental_diagnosis filled (not treatment records)
 */
export function prescriptionToDiagnosisState(
  prescription: PrescriptionData
): DiagnosisState {
  // Collect all teeth and their conditions from ONLY diagnosis records
  // Skip treatment records (where treatment_plan is filled) and empty records
  const conditions: Record<string, string[]> = {};
  const notes: Record<string, string> = {};

  prescription.treatmentPlans.forEach((record) => {
    // Skip records without diagnosis
    if (!record.dental_diagnosis?.trim()) {
      return;
    }
    
    const teethInRecord = diagnosisRecordToTeethSet(record);
    
    // Skip if no teeth in this record
    if (teethInRecord.size === 0) {
      console.warn("Skipping diagnosis record with no teeth:", record);
      return;
    }
    
    teethInRecord.forEach((tooth) => {
      const existing = conditions[tooth] || [];
      if (!existing.includes(record.dental_diagnosis)) {
        conditions[tooth] = [...existing, record.dental_diagnosis];
      }
      if (record.diagnosis_note && !notes[tooth]) {
        notes[tooth] = record.diagnosis_note;
      }
    });
  });

  return {
    selected: new Set(),
    conditions,
    notes,
    generalTags: prescription.medicalHistory || [],
    diagName: "", // No longer used - conditions are stored per tooth
    history: [],
    future: [],
  };
}

/**
 * Initialize TreatmentState from PrescriptionData
 * Maps treatmentPlans to visits structure for timeline display
 * Reconstructs separate visits from visitNumber field
 * Preserves healing periods in timeline order
 */
export function prescriptionToTreatmentState(
  prescription: PrescriptionData
): TreatmentState {
  // Separate treatment records from healing records
  const treatmentRecords = prescription.treatmentPlans.filter(record => 
    record.treatment_plan && record.treatment_plan.trim().length > 0
  );

  const healingRecords = prescription.treatmentPlans.filter(record =>
    record.healingDays && record.healingDays > 0 && !record.treatment_plan?.trim()
  );

  // Group treatments by visitNumber
  const treatmentsByVisit: Record<number, any[]> = {};
  let maxVisitNumber = 0;

  const treatments: any[] = treatmentRecords.map((record, idx) => {
    const teethSet = diagnosisRecordToTeethSet(record);
    const teethArray = Array.from(teethSet)
      .map(Number)
      .sort((a, b) => a - b);
    
    // Only include if teeth are present
    if (teethArray.length === 0) {
      console.warn("Skipping treatment record with no teeth:", record);
      return null;
    }
    
    // Try to get item details from treatment_items array, fallback to defaults
    let qty = teethArray.length;
    let unitPrice = 0;
    
    let note = "";
    if (record.treatment_items && Array.isArray(record.treatment_items) && record.treatment_items.length > 0) {
      const item = record.treatment_items[0];
      qty = item.qty ?? teethArray.length;
      unitPrice = item.unitPrice ?? 0;
      note = typeof item.note === "string" ? item.note : "";
    }
    
    const visitNum = record.visitNumber ?? 1;
    maxVisitNumber = Math.max(maxVisitNumber, visitNum);
    
    if (!treatmentsByVisit[visitNum]) {
      treatmentsByVisit[visitNum] = [];
    }

    const treatment = {
      id: idx + 1,
      name: record.treatment_plan.trim(),
      teeth: teethArray,
      qty,
      unitPrice,
      note,
      status: record.status,
      statusNote: record.status_note,
    };
    
    treatmentsByVisit[visitNum].push(treatment);
    return treatment;
  }).filter(t => t !== null);

  // Build timeline with separate visits and healing periods
  const timeline: any[] = [];
  
  // Reconstruct visits in order
  for (let visitNum = 1; visitNum <= maxVisitNumber; visitNum++) {
    timeline.push({
      type: "visit" as const,
      id: `v${visitNum}`,
      data: {
        treatments: treatmentsByVisit[visitNum] || [],
        createdAt: new Date().toISOString(),
      },
    });

    // Add any healing periods that belong to this visit
    healingRecords
      .filter(h => (h.visitNumber ?? 1) === visitNum)
      .sort((a, b) => (a.healingIndex ?? 0) - (b.healingIndex ?? 0))
      .forEach((healing) => {
        timeline.push({
          type: "healing" as const,
          id: `h${(healing.healingIndex ?? 1)}`,
          data: { days: healing.healingDays ?? 15 },
        });
      });
  }

  // If no timeline items were created, provide default
  if (timeline.length === 0) {
    timeline.push({
      type: "visit" as const,
      id: "v1",
      data: {
        treatments: [],
        createdAt: new Date().toISOString(),
      },
    });
  }

  // Extract billing info from first treatment record (shared across all treatments in a plan)
  let discountValue = 0;
  let discountType: "percent" | "amount" = "percent";
  let planNotes = "";
  
  if (treatmentRecords.length > 0) {
    const firstRecord = treatmentRecords[0];
    discountValue = firstRecord.discount_value ?? 0;
    discountType = firstRecord.discount_type ?? "percent";
    planNotes = firstRecord.plan_notes ?? "";
  }

  return {
    selected: new Set(),
    timeline,
    nextVisitId: maxVisitNumber + 2,
    nextHealingId: healingRecords.length + 1,
    nextTreatmentId: treatments.length + 1,
    discountValue,
    discountType,
    planNotes,
  };
}

// ==================== STATE HOOKS → PRESCRIPTION DATA ====================

/**
 * Convert DiagnosisState back to DiagnosisRecord[] for PrescriptionData
 * Only saves if diagnosis is COMPLETE (has teeth AND condition)
 * These records will have ONLY dental_diagnosis filled (not treatment_plan)
 */
export function diagnosisStateToPrescriptionRecords(
  state: DiagnosisState
): DiagnosisRecord[] {
  const teethWithConditions = Object.keys(state.conditions).filter(
    (tooth) => Array.isArray(state.conditions[tooth]) && state.conditions[tooth].length > 0
  );

  // Only save if there is at least one tooth with conditions
  if (teethWithConditions.length === 0) {
    console.log("Diagnosis not complete - no teeth or conditions");
    return [];
  }

  const records: DiagnosisRecord[] = [];

  // Create records per tooth-condition so each tooth keeps its own diagnosis
  teethWithConditions.forEach((tooth) => {
    const conditions = state.conditions[tooth] || [];
    conditions.forEach((condition) => {
      if (!condition || typeof condition !== "string" || condition.trim().length === 0) {
        return;
      }
      const record = teethSetToDiagnosisRecord(
        new Set<string>([tooth]),
        condition.trim(),
        "" // treatment_plan is empty for diagnosis records
      );
      if (state.notes[tooth]?.trim()) {
        record.diagnosis_note = state.notes[tooth].trim();
      }
      records.push(record);
    });
  });

  return records;
}

/**
 * Convert TreatmentState back to DiagnosisRecord[] for PrescriptionData
 * Creates records with ONLY treatment_plan filled (not dental_diagnosis)
 * Includes treatment items with prices and billing information
 * Tracks which visit each treatment belongs to
 */
export function treatmentStateToPrescriptionRecords(
  state: TreatmentState
): DiagnosisRecord[] {
  const records: DiagnosisRecord[] = [];

  let visitCounter = 0;
  let healingCounter = 0;

  state.timeline.forEach((item) => {
    if (item.type === "visit") {
      visitCounter++;
      
      if (item.data.treatments) {
        item.data.treatments.forEach((treatment) => {
          // Only create record if treatment has teeth and a valid name
          const hasTeeth = treatment.teeth && Array.isArray(treatment.teeth) && treatment.teeth.length > 0;
          const hasValidName = treatment.name && typeof treatment.name === 'string' && treatment.name.trim().length > 0;
          
          if (!hasTeeth || !hasValidName) {
            console.warn("Skipping invalid treatment:", { treatment, hasTeeth, hasValidName });
            return;
          }
          
          const teeth = new Set(treatment.teeth.map(String));
          // Create record with ONLY treatment_plan filled (dental_diagnosis is empty)
          const record = teethSetToDiagnosisRecord(
            teeth,
            "", // dental_diagnosis is empty for treatment records
            treatment.name.trim()  // treatment_plan is filled (trimmed)
          );
          
          // Add treatment item details with qty and unitPrice
          record.treatment_items = [{
            name: treatment.name.trim(),
            qty: treatment.qty,
            unitPrice: treatment.unitPrice,
            note: treatment.note,
          }];
          
          // Add billing information
          record.discount_value = state.discountValue;
          record.discount_type = state.discountType;
          record.plan_notes = state.planNotes;
          
          // Track which visit this treatment belongs to
          record.visitNumber = visitCounter;
          if (treatment.status) record.status = treatment.status;
          if (treatment.statusNote) record.status_note = treatment.statusNote;
          
          records.push(record);
        });
      }
    } else if (item.type === "healing") {
      healingCounter++;
      // Create a healing record marker
      const healingRecord: DiagnosisRecord = {
        ult: "",
        urt: "",
        llt: "",
        lrt: "",
        dental_diagnosis: "",
        treatment_plan: "",
        healingDays: (item.data as any).days,
        healingIndex: healingCounter,
        visitNumber: visitCounter, // Associate with current visit
      };
      records.push(healingRecord);
    }
  });

  return records;
}

/**
 * Merge diagnosis state + treatment state + medicines back into PrescriptionData
 * Diagnosis records have dental_diagnosis filled (treatment_plan empty)
 * Treatment records have treatment_plan filled (dental_diagnosis empty)
 * Both are preserved in the treatmentPlans array
 */
export function statesToPrescriptionData(
  diagnosisState: DiagnosisState,
  treatmentState: TreatmentState,
  baseData: PrescriptionData
): PrescriptionData {
  // Get new diagnosis records from diagnosis state
  const newDiagnosisRecords = diagnosisStateToPrescriptionRecords(diagnosisState);
  
  // Get new treatment records from treatment state
  const newTreatmentRecords = treatmentStateToPrescriptionRecords(treatmentState);

  // Always use newly generated records (which reflect current state)
  // This ensures deleted items are removed from the database
  let finalRecords = [...newDiagnosisRecords, ...newTreatmentRecords];
  
  // Comprehensive filter to remove ANY empty/invalid records
  // EXCEPT healing records which have no teeth but are still valid
  finalRecords = finalRecords.filter(record => {
    // Check if this is a healing record (has healingDays)
    const isHealing = record.healingDays && record.healingDays > 0;
    if (isHealing) {
      // Healing records are valid even without teeth or diagnosis/treatment
      return true;
    }
    
    // Check if record has any valid teeth data
    const hasTeeth = (record.ult?.trim() || record.urt?.trim() || record.llt?.trim() || record.lrt?.trim());
    if (!hasTeeth) {
      console.warn("Filtering out record with no teeth:", record);
      return false;
    }
    
    // Diagnosis record: must have dental_diagnosis filled
    const hasDiagnosis = record.dental_diagnosis && record.dental_diagnosis.trim().length > 0;
    
    // Treatment record: must have treatment_plan filled
    const hasTreatment = record.treatment_plan && record.treatment_plan.trim().length > 0;
    
    // At least one must be filled
    if (!hasDiagnosis && !hasTreatment) {
      console.warn("Filtering out record with neither diagnosis nor treatment:", record);
      return false;
    }
    
    // Both cannot be filled simultaneously
    if (hasDiagnosis && hasTreatment) {
      console.warn("Filtering out record with both diagnosis and treatment (invalid state):", record);
      return false;
    }
    
    return true;
  });

  console.log("Saving prescription with", finalRecords.length, "treatment plan records");

  return {
    ...baseData,
    treatmentPlans: finalRecords,
    medicalHistory: diagnosisState.generalTags,
    suggestions: baseData.suggestions,
    medicines: baseData.medicines,
    medicineHistory: baseData.medicineHistory,
  };
}

/**
 * Full round-trip: PrescriptionData → States → PrescriptionData
 * For validation and consistency checking
 */
export function validateRoundTrip(
  original: PrescriptionData,
  diagnosis: DiagnosisState,
  treatment: TreatmentState
): PrescriptionData {
  const roundTrip = statesToPrescriptionData(diagnosis, treatment, original);
  return roundTrip;
}

// ==================== TEETH QUADRANT HELPERS ====================

/**
 * Get all teeth numbers for a specific quadrant
 * Quadrants: "UR" (Upper Right), "UL" (Upper Left), "LR" (Lower Right), "LL" (Lower Left)
 */
export function getTeethByQuadrant(quadrant: "UR" | "UL" | "LR" | "LL"): number[] {
  // FDI numbering system
  const ranges: Record<typeof quadrant, [number, number]> = {
    UR: [11, 18], // Upper Right: 11-18
    UL: [21, 28], // Upper Left: 21-28
    LL: [31, 38], // Lower Left: 31-38
    LR: [41, 48], // Lower Right: 41-48
  };

  const [start, end] = ranges[quadrant];
  return Array.from({ length: end - start + 1 }, (_, i) => start + i);
}

/**
 * Get quadrant from tooth number
 */
export function getQuadrantFromTooth(tooth: number): "UR" | "UL" | "LR" | "LL" {
  // FDI numbering system
  if (tooth >= 11 && tooth <= 18) return "UR";  // Upper Right
  if (tooth >= 21 && tooth <= 28) return "UL";  // Upper Left
  if (tooth >= 31 && tooth <= 38) return "LL";  // Lower Left
  if (tooth >= 41 && tooth <= 48) return "LR";  // Lower Right
  throw new Error(`Invalid tooth number: ${tooth}`);
}

/**
 * Format tooth label based on teeth type (Permanent vs Primary)
 */
export function formatToothLabel(
  tooth: number,
  teethType: "Permanent" | "Primary"
): string {
  if (teethType === "Permanent") {
    return tooth.toString();
  }
  // Primary teeth: A-E for each quadrant
  const quadrant = getQuadrantFromTooth(tooth);
  const teethInQuadrant = getTeethByQuadrant(quadrant);
  const index = teethInQuadrant.indexOf(tooth);
  return String.fromCharCode(65 + index); // A, B, C, D, E
}
