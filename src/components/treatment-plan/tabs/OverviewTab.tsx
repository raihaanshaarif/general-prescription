"use client";
import { usePrescriptionState } from "@/lib/usePrescriptionState";
import { formatInvestigation } from "@/lib/investigations";
import { formatMeal } from "@/lib/prescription-extras";
import { formatTaperSummary, isTapered } from "@/lib/medicine-taper";

interface OverviewTabProps {
  state: ReturnType<typeof usePrescriptionState>;
  options: {
    [key: string]: any;
  };
}

// Helper to check if a record has valid teeth data
function hasValidTeeth(record: any): boolean {
  return !!(record.ult?.trim() || record.urt?.trim() || record.llt?.trim() || record.lrt?.trim());
}

export default function OverviewTab({
  state,
  options,
}: OverviewTabProps) {
  return (
    <div className="space-y-4">
      {/* Chief Complaints */}
      <div className="bg-white border border-slate-200 rounded-lg p-4">
        <h3 className="text-[13px] font-semibold text-slate-900 mb-2">
          Chief Complaints
        </h3>
        <div className="flex flex-wrap gap-2">
          {state.chiefComplaints.length === 0 ? (
            <p className="text-[12px] text-slate-500 italic">None</p>
          ) : (
            state.chiefComplaints.map((item, idx) => (
              <span
                key={idx}
                className="inline-block bg-primary-100 text-primary-800 px-3 py-1 rounded-full text-[11px]"
              >
                {item}
              </span>
            ))
          )}
        </div>
      </div>

      {/* Medical History */}
      <div className="bg-white border border-slate-200 rounded-lg p-4">
        <h3 className="text-[13px] font-semibold text-slate-900 mb-2">
          Medical History
        </h3>
        <ul className="space-y-1">
          {state.medicalHistory.length === 0 ? (
            <p className="text-[12px] text-slate-500 italic">None</p>
          ) : (
            state.medicalHistory.map((item, idx) => (
              <li key={idx} className="text-[12px] text-slate-700">
                • {item}
              </li>
            ))
          )}
        </ul>
      </div>

      {/* Dental History */}
      <div className="bg-white border border-slate-200 rounded-lg p-4">
        <h3 className="text-[13px] font-semibold text-slate-900 mb-2">
          Dental History
        </h3>
        <ul className="space-y-1">
          {state.dentalHistory.length === 0 ? (
            <p className="text-[12px] text-slate-500 italic">None</p>
          ) : (
            state.dentalHistory.map((item, idx) => (
              <li key={idx} className="text-[12px] text-slate-700">
                • {item}
              </li>
            ))
          )}
        </ul>
      </div>

      {/* Investigations */}
      <div className="bg-white border border-slate-200 rounded-lg p-4">
        <h3 className="text-[13px] font-semibold text-slate-900 mb-2">
          Investigations
        </h3>
        <div className="flex flex-wrap gap-2">
          {state.investigations.length === 0 ? (
            <p className="text-[12px] text-slate-500 italic">None</p>
          ) : (
            state.investigations.map((item, idx) => (
              <span
                key={idx}
                className="inline-block bg-purple-100 text-purple-800 px-3 py-1 rounded-full text-[11px]"
              >
                {formatInvestigation(item)}
                {item.result?.trim() ? `: ${item.result.trim()}` : ""}
              </span>
            ))
          )}
        </div>
      </div>

      {/* Diagnosis */}
      <div className="bg-white border border-slate-200 rounded-lg p-4">
        <h3 className="text-[13px] font-semibold text-slate-900 mb-3">
          Diagnosis
        </h3>
        {state.currentData.treatmentPlans.filter(p => p.dental_diagnosis?.trim() && hasValidTeeth(p)).length === 0 ? (
          <p className="text-[12px] text-slate-500 italic">
            No diagnoses added yet
          </p>
        ) : (
          <div className="space-y-3">
            {state.currentData.treatmentPlans
              .filter(p => p.dental_diagnosis?.trim() && hasValidTeeth(p))
              .map((plan, idx) => (
              <div key={idx} className="bg-primary-50 p-3 rounded border border-primary-200">
                <p className="text-[12px] font-semibold text-primary-900">
                  {plan.dental_diagnosis}
                </p>
                <p className="text-[11px] text-primary-700 mt-1">
                  <span className="font-medium">Teeth:</span>{" "}
                  {[plan.ult, plan.urt, plan.llt, plan.lrt]
                    .filter(Boolean)
                    .join(", ")}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Treatment Plan */}
      <div className="bg-white border border-slate-200 rounded-lg p-4">
        <h3 className="text-[13px] font-semibold text-slate-900 mb-3">
          Treatment Plan
        </h3>
        {state.currentData.treatmentPlans.filter(p => p.treatment_plan?.trim() && hasValidTeeth(p)).length === 0 ? (
          <p className="text-[12px] text-slate-500 italic">
            No treatments added yet
          </p>
        ) : (
          <div className="space-y-3">
            {state.currentData.treatmentPlans
              .filter(p => p.treatment_plan?.trim() && hasValidTeeth(p))
              .map((plan, idx) => (
              <div key={idx} className="bg-purple-50 p-3 rounded border border-purple-200">
                <p className="text-[12px] font-semibold text-purple-900">
                  {plan.treatment_plan}
                </p>
                <p className="text-[11px] text-purple-700 mt-1">
                  <span className="font-medium">Teeth:</span>{" "}
                  {[plan.ult, plan.urt, plan.llt, plan.lrt]
                    .filter(Boolean)
                    .join(", ")}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Medicines */}
      <div className="bg-white border border-slate-200 rounded-lg p-4">
        <h3 className="text-[13px] font-semibold text-slate-900 mb-3">
          Medications
        </h3>
        {state.medicines.length === 0 ? (
          <p className="text-[12px] text-slate-500 italic">No medicines added</p>
        ) : (
          <div className="space-y-2">
            {state.medicines.map((med, idx) => (
              <div key={idx} className="bg-slate-50 p-3 rounded text-[12px]">
                <p className="font-medium text-slate-900">{med.name}</p>
                <p className="text-slate-700">
                  {isTapered(med) ? formatTaperSummary(med) : `${med.dose} • ${med.duration}`}
                  {med.dosage_type ? ` • ${med.dosage_type}` : ""}
                </p>
                <p className="text-slate-600 text-[11px]">
                  {med.meal?.trim() ? formatMeal(med.meal) : ""}{med.others_instruction ? ` • ${med.others_instruction}` : ""}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Suggestions */}
      <div className="bg-white border border-slate-200 rounded-lg p-4">
        <h3 className="text-[13px] font-semibold text-slate-900 mb-2">
          Advice
        </h3>
        <ul className="space-y-1">
          {state.suggestions.length === 0 ? (
            <p className="text-[12px] text-slate-500 italic">None</p>
          ) : (
            state.suggestions.map((sugg, idx) => (
              <li key={idx} className="text-[12px] text-slate-700">
                • {sugg.name} ({sugg.type})
              </li>
            ))
          )}
        </ul>
      </div>

      {/* Department */}
      <div className="bg-white border border-slate-200 rounded-lg p-4">
        <h3 className="text-[13px] font-semibold text-slate-900 mb-2">
          Department
        </h3>
        <div className="flex flex-wrap gap-2">
          {Object.entries(state.department)
            .filter(([, active]) => active)
            .length === 0 ? (
            <p className="text-[12px] text-slate-500 italic">None selected</p>
          ) : (
            Object.entries(state.department)
              .filter(([, active]) => active)
              .map(([dept]) => (
                <span
                  key={dept}
                  className="inline-block bg-primary-100 text-primary-800 px-3 py-1 rounded-full text-[11px]"
                >
                  {dept}
                </span>
              ))
          )}
        </div>
      </div>

      {/* Next Visit */}
      <div className="bg-white border border-slate-200 rounded-lg p-4">
        <h3 className="text-[13px] font-semibold text-slate-900 mb-2">
          Next Visit
        </h3>
        <p className="text-[12px] text-slate-700">
          {state.nextVisitDate || <span className="text-slate-500">Not set</span>}
        </p>
      </div>

      {/* Plan Notes */}
      <div className="bg-white border border-slate-200 rounded-lg p-4">
        <h3 className="text-[13px] font-semibold text-slate-900 mb-2">
          Treatment Plan Notes
        </h3>
        <p className="text-[12px] text-slate-700 whitespace-pre-wrap">
          {state.treatment.state.planNotes || (
            <span className="text-slate-500 italic">No notes</span>
          )}
        </p>
      </div>
    </div>
  );
}
