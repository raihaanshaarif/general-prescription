"use client";
import { useEffect, useState, useCallback, useRef } from "react";
import { useDiagnosisState } from "./useDiagnosisState";
import { useTreatmentState } from "./useTreatmentState";
import type { PrescriptionData, Medicine, SuggestionItem, MedicineHistoryEntry } from "./types";
import type { InvestigationItem } from "./investigations";
import { statesToPrescriptionData, prescriptionToDiagnosisState, prescriptionToTreatmentState } from "./prescription-mappers";

interface UsePrescriptionStateProps {
  initialData: PrescriptionData;
  appointmentId: number;
  onAutoSave?: (data: PrescriptionData) => Promise<void>;
  debounceMs?: number;
}

export function usePrescriptionState({
  initialData,
  appointmentId,
  onAutoSave,
  debounceMs = 2000,
}: UsePrescriptionStateProps) {
  // Sub-state hooks
  const diagnosis = useDiagnosisState();
  const treatment = useTreatmentState();

  // Initialize diagnosis and treatment states from prescription data on mount
  useEffect(() => {
    console.log("[usePrescriptionState] Initializing from database. Total records:", initialData.treatmentPlans?.length || 0);
    initialData.treatmentPlans?.forEach((record, idx) => {
      console.log(`  Record ${idx}:`, {
        dental_diagnosis: record.dental_diagnosis?.substring(0, 30),
        treatment_plan: record.treatment_plan?.substring(0, 30),
        teeth: [record.ult, record.urt, record.llt, record.lrt].filter(Boolean).join(", ") || "(no teeth)",
      });
    });

    const diagState = prescriptionToDiagnosisState(initialData);
    const treatState = prescriptionToTreatmentState(initialData);
    
    console.log("[usePrescriptionState] After mapping - Diagnosis teeth:", diagState.selected.size);
    
    diagnosis.initialize(diagState);
    treatment.initialize(treatState);
  }, []);  // Only run on mount - don't re-initialize on prop changes

  // Additional prescription data
  const [medicines, setMedicines] = useState<Medicine[]>(initialData.medicines || []);
  const [suggestions, setSuggestions] = useState<SuggestionItem[]>(
    initialData.suggestions || []
  );
  const [medicineHistory, setMedicineHistory] = useState<MedicineHistoryEntry[]>(
    initialData.medicineHistory || []
  );
  const [chiefComplaints, setChiefComplaints] = useState<string[]>(
    initialData.chiefComplaints || []
  );
  const [dentalHistory, setDentalHistory] = useState<string[]>(
    initialData.dentalHistory || []
  );
  const [medicalHistory, setMedicalHistory] = useState<string[]>(
    initialData.medicalHistory || []
  );
  const [investigations, setInvestigations] = useState<InvestigationItem[]>(
    initialData.investigations || []
  );
  const [teethDrawing, setTeethDrawing] = useState<string>(
    initialData.teethDrawing || ""
  );
  const [teethType, setTeethType] = useState<"Permanent" | "Primary">(
    initialData.teethType || "Permanent"
  );
  const [department, setDepartment] = useState<Record<string, boolean>>(
    initialData.department || {}
  );
  const [nextVisitDate, setNextVisitDate] = useState<string>(
    initialData.nextVisitDate || ""
  );

  // Auto-save state
  const [isSaving, setIsSaving] = useState(false);
  const [lastSaveTime, setLastSaveTime] = useState(new Date());
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isFirstRenderRef = useRef(true);

  // Construct current prescription data - should reflect merged diagnosis/treatment states
  const currentData: PrescriptionData = {
    chiefComplaints,
    medicalHistory,
    dentalHistory,
    investigations,
    onExamination: initialData.onExamination,
    vitals: initialData.vitals,
    referral: initialData.referral,
          anaesthetic: initialData.anaesthetic,
    specialNote: initialData.specialNote,
    treatmentPlans: (() => {
      // Merge diagnosis and treatment data to get the current treatment plans
      const merged = statesToPrescriptionData(
        diagnosis.state,
        treatment.state,
        {
          chiefComplaints,
          medicalHistory,
          dentalHistory,
          investigations,
          onExamination: initialData.onExamination,
          vitals: initialData.vitals,
          referral: initialData.referral,
          anaesthetic: initialData.anaesthetic,
          specialNote: initialData.specialNote,
          treatmentPlans: initialData.treatmentPlans,
          medicines,
          medicineHistory,
          suggestions,
          teethDrawing,
          teethType,
          department,
          nextVisitDate,
        }
      );
      return merged.treatmentPlans;
    })(),
    medicines,
    medicineHistory,
    suggestions,
    teethDrawing,
    teethType,
    department,
    nextVisitDate,
  };

  // Perform save - reads current state directly from hooks (not refs)
  // This ensures delete operations are immediately persisted
  const performSave = useCallback(async () => {
    if (!onAutoSave) return;

    // Construct fresh data from current state (read directly from hooks)
    // This ensures deleted records are properly removed
    const dataToSave = statesToPrescriptionData(
      diagnosis.state,
      treatment.state,
      {
        chiefComplaints,
        medicalHistory,
        dentalHistory,
        investigations,
        // Edited in the Prescription view only; passed through unchanged
        onExamination: initialData.onExamination,
        vitals: initialData.vitals,
        referral: initialData.referral,
          anaesthetic: initialData.anaesthetic,
        specialNote: initialData.specialNote,
        treatmentPlans: [], // Start with empty - let statesToPrescriptionData generate all records
        medicines,
        medicineHistory,
        suggestions,
        teethDrawing,
        teethType,
        department,
        nextVisitDate,
      }
    );

    setIsSaving(true);
    try {
      await onAutoSave(dataToSave);
      setLastSaveTime(new Date());
    } catch (error) {
      console.error("Failed to save prescription:", error);
    } finally {
      setIsSaving(false);
    }
  }, [
    onAutoSave,
    diagnosis.state,
    treatment.state,
    chiefComplaints,
    medicalHistory,
    dentalHistory,
    investigations,
    medicines,
    medicineHistory,
    suggestions,
    teethDrawing,
    teethType,
    department,
    nextVisitDate,
  ]);

  // Set up auto-save effect - but NOT for diagnosis/treatment changes
  useEffect(() => {
    // Skip on first render
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      return;
    }

    // Clear existing timer
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }

    // Set new timer - only auto-save for medicines, medical history, etc.
    // Do NOT auto-save on diagnosis/treatment changes
    saveTimerRef.current = setTimeout(() => {
      performSave();
    }, debounceMs);

    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
    };
  }, [
    // NOTE: Removed diagnosis.state and treatment.state from here
    // Diagnosis/treatment only saves on explicit performSave() call
    medicines,
    suggestions,
    medicineHistory,
    chiefComplaints,
    dentalHistory,
    medicalHistory,
    investigations,
    teethDrawing,
    department,
    nextVisitDate,
    debounceMs,
    performSave, // performSave is now stable (doesn't depend on diagnosis/treatment)
  ]);

  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  return {
    // Sub-states
    diagnosis,
    treatment,

    // Medicines
    medicines,
    setMedicines,
    addMedicine: (medicine: Medicine) =>
      setMedicines([...medicines, medicine]),
    removeMedicine: (index: number) =>
      setMedicines(medicines.filter((_, i) => i !== index)),
    updateMedicine: (index: number, medicine: Medicine) =>
      setMedicines(medicines.map((m, i) => (i === index ? medicine : m))),

    // Suggestions
    suggestions,
    setSuggestions,
    addSuggestion: (suggestion: SuggestionItem) =>
      setSuggestions([...suggestions, suggestion]),
    removeSuggestion: (index: number) =>
      setSuggestions(suggestions.filter((_, i) => i !== index)),

    // Medicine History
    medicineHistory,
    setMedicineHistory,

    // Chief Complaints
    chiefComplaints,
    setChiefComplaints,
    addChiefComplaint: (complaint: string) =>
      setChiefComplaints([...chiefComplaints, complaint]),
    removeChiefComplaint: (index: number) =>
      setChiefComplaints(chiefComplaints.filter((_, i) => i !== index)),

    // Dental History
    dentalHistory,
    setDentalHistory,
    addDentalHistory: (history: string) =>
      setDentalHistory([...dentalHistory, history]),
    removeDentalHistory: (index: number) =>
      setDentalHistory(dentalHistory.filter((_, i) => i !== index)),

    // Medical History
    medicalHistory,
    setMedicalHistory,
    addMedicalHistory: (history: string) =>
      setMedicalHistory([...medicalHistory, history]),
    removeMedicalHistory: (index: number) =>
      setMedicalHistory(medicalHistory.filter((_, i) => i !== index)),

    // Investigations
    investigations,
    setInvestigations,
    addInvestigation: (investigation: InvestigationItem) =>
      setInvestigations([...investigations, investigation]),
    removeInvestigation: (index: number) =>
      setInvestigations(investigations.filter((_, i) => i !== index)),

    // Teeth Drawing
    teethDrawing,
    setTeethDrawing,

    // Teeth Type
    teethType,
    setTeethType,

    // Department
    department,
    setDepartment,
    toggleDepartment: (dept: string) =>
      setDepartment({ ...department, [dept]: !department[dept] }),

    // Next Visit
    nextVisitDate,
    setNextVisitDate,

    // Save state
    isSaving,
    lastSaveTime,
    performSave,

    // Current data snapshot
    currentData,
  };
}
