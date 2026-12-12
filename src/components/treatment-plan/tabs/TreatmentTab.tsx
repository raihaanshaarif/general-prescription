"use client";
import { useState, useRef, useEffect, useMemo } from "react";
import {
  CalendarPlus,
  Leaf,
  Trash2,
  Plus,
  LayoutList,
  DollarSign,
  ChevronDown,
  StickyNote,
} from "lucide-react";
import { TeethChart } from "@/components/teeth-chart";
import { useToast } from "@/components/toast";
import { usePrescriptionState } from "@/lib/usePrescriptionState";
import type { TreatmentStatus, VisitData } from "@/lib/types";
import { TREATMENT_CATEGORIES, TREATMENT_CATEGORY_LABELS } from "@/lib/teeth";
import { AddPaymentModal } from "./AddPaymentModal";
import { ViewPaymentsModal } from "./ViewPaymentsModal";
import TreatmentNoteModal from "./TreatmentNoteModal";
import type { PatientHistory } from "@/lib/tooth-history";
import { formatCurrency } from "@/lib/utils";

interface TreatmentTabProps {
  state: ReturnType<typeof usePrescriptionState>;
  options: {
    treatmentPlans: string[];
    [key: string]: any;
  };
  appointmentId?: number;
  history?: PatientHistory;
}

export default function TreatmentTab({
  state,
  options,
  appointmentId,
  history,
}: TreatmentTabProps) {
  const extractionVariants = new Set([
    "Extraction",
    "Surgical Extraction",
    "Remove Existing Implant",
  ]);
  const prosthesisRemovalVariants = new Set([
    "Bridge Removal",
    "Crown Removal",
  ]);
  const fillingVariants = new Set([
    "Filling",
    "Temporary Filling",
    "Medicated Filling",
  ]);
  const denturesVariants = new Set([
    "Temporary Bridge",
    "Temporary Crown",
    "Overdenture",
    "Overdentures",
    "Preci-Vertix",
  ]);
  const rootCanalVariants = new Set([
    "Root Canal Treatment",
    "Root Canal Treatment - 1 Root",
    "Root Canal Treatment - 2 Root",
    "Root Canal Treatment - 3 Root",
    "Root Canal Re-Treatment",
    "Post",
    "Parapulpal Pin",
  ]);
  const implantVariants = new Set([
    "Implant",
    "Abutment",
    "Abulment",
    "Implant + Abutment",
    "Implant (One-Phase)",
    "Healing Screw",
    "Gingiva Former",
    "Bar",
  ]);
  const crownVariants = new Set([
    "Crown",
    "Veneer",
    "Veneer Preparation",
    "Telescopic Crown",
    "Filing",
  ]);
  const onlayVariants = new Set([
    "Onlay",
    "Inlay Preparation",
    "Onlay Preparation",
  ]);
  const inlayOnlayVariants = new Set([
    "Inlay",
    "Onlay",
    "Inlay Preparation",
    "Onlay Preparation",
  ]);
  const inlayOnlayTeeth = new Set([
    14, 15, 16, 17, 18,
    24, 25, 26, 27, 28,
    34, 35, 36, 37, 38,
    44, 45, 46, 47, 48,
  ]);
  const noteTreatments = new Set([
    "Prosthetic Screw",
    "Prosthetic Screw (Lateral)",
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
  ]);
  const [selectedTreatment, setSelectedTreatment] = useState("");
  const { toast } = useToast();
  const [noteModal, setNoteModal] = useState<
    | { mode: "add"; name: string }
    | { mode: "edit"; visitId: string; treatmentId: number; name: string; current: string }
    | null
  >(null);
  const [showAddPaymentModal, setShowAddPaymentModal] = useState(false);
  const [showViewPaymentsModal, setShowViewPaymentsModal] = useState(false);
  const [payments, setPayments] = useState<any[]>([]);
  const [totalPayments, setTotalPayments] = useState(0);
  const [previousDue, setPreviousDue] = useState(0);
  /** Investigations done in the chamber this visit are billed separately from the plan */
  const [investigationBill, setInvestigationBill] = useState<{ netAmount: number; paidAmount: number } | null>(null);
  const [openCategory, setOpenCategory] = useState<string | null>(null);
  const treatmentCategoryRef = useRef<HTMLDivElement>(null);

  const treatmentOptionGroups = useMemo(() => {
    const availableOptions = (options.treatmentPlans && options.treatmentPlans.length > 0
      ? options.treatmentPlans
      : Object.values(TREATMENT_CATEGORIES).flat()
    ).filter((item): item is string => Boolean(item && item.trim()));

    return Object.fromEntries(
      Object.entries(TREATMENT_CATEGORIES).map(([key, items]) => [
        key,
        items.filter((item) => availableOptions.includes(item)),
      ])
    ) as Record<string, string[]>;
  }, [options.treatmentPlans]);

  // Fetch payments and previous due on component mount and when appointmentId changes
  useEffect(() => {
    if (appointmentId) {
      fetchPayments();
      fetchPreviousDue();
    }
  }, [appointmentId]);

  const fetchPayments = async () => {
    if (!appointmentId) return;
    try {
      const res = await fetch(`/api/appointments/${appointmentId}/payments`);
      if (res.ok) {
        const data = await res.json();
        setPayments(data);
        // Calculate total paid
        const total = data.reduce((sum: number, payment: any) => sum + (payment.reversed ? 0 : payment.amount || 0), 0);
        setTotalPayments(total);
      }
    } catch (err) {
      console.error("Failed to fetch payments:", err);
    }
  };

  const fetchPreviousDue = async () => {
    if (!appointmentId) return;
    try {
      const res = await fetch(`/api/appointments/${appointmentId}/previous-due`);
      if (res.ok) {
        const data = await res.json();
        setPreviousDue(data.previousDue || 0);
        const inv = (Array.isArray(data.visitBills) ? data.visitBills : []).filter(
          (b: { treatmentType: string }) => b.treatmentType === "investigation"
        );
        setInvestigationBill(
          inv.length
            ? {
                netAmount: inv.reduce((s: number, b: { netAmount: number }) => s + Number(b.netAmount || 0), 0),
                paidAmount: inv.reduce((s: number, b: { paidAmount: number }) => s + Number(b.paidAmount || 0), 0),
              }
            : null
        );
      }
    } catch (err) {
      console.error("Failed to fetch previous due:", err);
      // If endpoint doesn't exist, previousDue stays 0
    }
  };

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (treatmentCategoryRef.current && !treatmentCategoryRef.current.contains(e.target as Node)) {
        setOpenCategory(null);
      }
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const handleAddTreatment = (treatmentName: string) => {
    if (treatmentName) {
      if (inlayOnlayVariants.has(treatmentName)) {
        const selectedTeeth = Array.from(state.treatment.state.selected).map(Number);
        const hasInvalidTooth = selectedTeeth.some((tooth) => !inlayOnlayTeeth.has(tooth));
        if (hasInvalidTooth) {
          toast("error", "Warning Inlay/Onlay can only be applied to back teeth (premolars and molars)");
          return;
        }
      }
      if (noteTreatments.has(treatmentName)) {
        setSelectedTreatment("");
        setOpenCategory(null);
        setNoteModal({ mode: "add", name: treatmentName });
        return;
      }
      state.treatment.addTreatment(treatmentName);
      setSelectedTreatment("");
      setOpenCategory(null);
    }
  };

  async function handleDeleteVisit(id: string) {
    state.treatment.deleteVisit(id);
    // Delete does NOT auto-save - requires explicit Save button click
  }

  async function handleDeleteHealing(id: string) {
    state.treatment.deleteHealing(id);
    // Delete does NOT auto-save - requires explicit Save button click
  }

  async function handleDeleteTreatment(visitId: string, treatmentId: number) {
    console.log("Deleting treatment:", { visitId, treatmentId });
    state.treatment.deleteTreatment(visitId, treatmentId);
    // Delete does NOT auto-save - requires explicit Save button click
    console.log("Treatment deleted from UI - click Save to persist");
  }

  function handleOpenTreatmentNote(visitId: string, treatmentId: number, name: string, current: string) {
    setNoteModal({ mode: "edit", visitId, treatmentId, name, current });
  }

  // Compute visit numbering
  let visitCounter = 0;
  const numberedTimeline = state.treatment.state.timeline.map((item) => {
    if (item.type === "visit") visitCounter++;
    return { ...item, displayNum: visitCounter };
  });

  const treatmentConditions = state.treatment.state.timeline.reduce(
    (acc, item) => {
      if (item.type !== "visit") return acc;
      const treatments = (item.data as VisitData).treatments || [];
      treatments.forEach((treatment) => {
        if (extractionVariants.has(treatment.name)) {
          treatment.teeth.forEach((tooth) => {
            const key = String(tooth);
            const current = acc[key] || [];
            if (!current.includes("Extraction")) {
              acc[key] = [...current, "Extraction"];
            }
          });
        }
        if (prosthesisRemovalVariants.has(treatment.name)) {
          treatment.teeth.forEach((tooth) => {
            const key = String(tooth);
            const current = acc[key] || [];
            if (!current.includes("Prosthesis Removal")) {
              acc[key] = [...current, "Prosthesis Removal"];
            }
          });
        }
        if (fillingVariants.has(treatment.name)) {
          treatment.teeth.forEach((tooth) => {
            const key = String(tooth);
            const current = acc[key] || [];
            if (!current.includes("Filling")) {
              acc[key] = [...current, "Filling"];
            }
          });
        }
        if (denturesVariants.has(treatment.name)) {
          treatment.teeth.forEach((tooth) => {
            const key = String(tooth);
            const current = acc[key] || [];
            if (!current.includes(treatment.name)) {
              acc[key] = [...current, treatment.name];
            }
          });
        }
        if (rootCanalVariants.has(treatment.name)) {
          treatment.teeth.forEach((tooth) => {
            const key = String(tooth);
            const current = acc[key] || [];
            if (!current.includes(treatment.name)) {
              acc[key] = [...current, treatment.name];
            }
          });
        }
        if (implantVariants.has(treatment.name)) {
          treatment.teeth.forEach((tooth) => {
            const key = String(tooth);
            const current = acc[key] || [];
            if (!current.includes(treatment.name)) {
              acc[key] = [...current, treatment.name];
            }
          });
        }
        if (crownVariants.has(treatment.name)) {
          treatment.teeth.forEach((tooth) => {
            const key = String(tooth);
            const current = acc[key] || [];
            if (!current.includes(treatment.name)) {
              acc[key] = [...current, treatment.name];
            }
          });
        }
        if (onlayVariants.has(treatment.name)) {
          treatment.teeth.forEach((tooth) => {
            const key = String(tooth);
            const current = acc[key] || [];
            if (!current.includes("Onlay")) {
              acc[key] = [...current, "Onlay"];
            }
          });
        }
      });
      return acc;
    },
    {} as Record<string, string[]>
  );

  return (
    <div className="space-y-4">
      {/* Teeth Chart */}
      <div className="bg-white border border-slate-200 rounded-lg p-4">
        <h3 className="text-[13px] font-semibold text-slate-900 mb-3">
          Teeth Diagram
        </h3>
        <TeethChart
          selected={state.treatment.state.selected}
          conditions={treatmentConditions}
          diagnosisConditions={state.diagnosis.state.conditions}
          historyConditions={history?.visits.length ? history.drawn : undefined}
          marks={history?.visits.length ? history.marks : undefined}
          onToggle={(num) => state.treatment.toggleTooth(num)}
        />
      </div>

      {/* Treatment Categories */}
      <div ref={treatmentCategoryRef} className="bg-white border border-slate-200 rounded-lg p-4 relative">
        <h3 className="text-[13px] font-semibold text-slate-900 mb-3">
          Treatment Type
        </h3>
        <div className="flex flex-wrap gap-2">
          {Object.entries(TREATMENT_CATEGORY_LABELS).map(([key, label]) => (
            <div key={key} className="relative">
              <button
                onClick={() => setOpenCategory(openCategory === key ? null : key)}
                className="flex items-center gap-1 px-3 py-1.5 border border-slate-300 rounded text-[12px] text-slate-600 hover:bg-primary-50 hover:border-primary-400 hover:text-primary-600 transition-colors"
              >
                {label}
                <ChevronDown size={12} />
              </button>

              {/* Dropdown Menu */}
              {openCategory === key && (
                <div className="absolute top-full left-0 mt-1 bg-white border border-slate-300 rounded shadow-lg z-10 max-h-64 overflow-y-auto">
                  {(treatmentOptionGroups[key] ?? TREATMENT_CATEGORIES[key]).map((item) => (
                    <button
                      key={item}
                      onClick={() => {
                        let chosen = item;
                        if (item === "Custom...") {
                          const val = prompt("Enter custom treatment name");
                          if (!val?.trim()) return;
                          chosen = val.trim();
                          setSelectedTreatment("");
                          setOpenCategory(null);
                          setNoteModal({ mode: "add", name: chosen });
                          return;
                        }
                        handleAddTreatment(chosen);
                      }}
                      className="block w-full text-left px-4 py-2 text-[12px] text-slate-700 hover:bg-primary-50 transition-colors whitespace-nowrap"
                    >
                      {item}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}

          {/* Custom Input */}
          <input
            type="text"
            placeholder="Custom treatment"
            value={selectedTreatment}
            onChange={(e) => setSelectedTreatment(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleAddTreatment(selectedTreatment);
            }}
            className="px-3 py-1.5 border border-slate-300 rounded text-[12px] outline-none focus:border-primary-600"
          />
          <button
            onClick={() => handleAddTreatment(selectedTreatment)}
            className="bg-primary-600 text-white rounded px-3 py-1.5 text-[12px] font-medium hover:bg-primary-700"
          >
            <Plus size={14} />
          </button>
        </div>
      </div>

      {/* Add Visit / Healing Buttons */}
      <div className="flex gap-2">
        <button
          onClick={state.treatment.addVisit}
          className="flex items-center gap-2 bg-primary-600 text-white rounded px-4 py-2 text-[12px] font-semibold hover:bg-primary-700"
        >
          <CalendarPlus size={14} /> Add Visit
        </button>
        <button
          onClick={state.treatment.addHealing}
          className="flex items-center gap-2 bg-emerald-600 text-white rounded px-4 py-2 text-[12px] font-semibold hover:bg-emerald-700"
        >
          <Leaf size={14} /> Add Healing Period
        </button>
      </div>

      {/* Timeline */}
      <div className="space-y-2">
        {numberedTimeline.map((item) =>
          item.type === "visit" ? (
            <VisitCard
              key={item.id}
              visitId={item.id}
              visitNum={item.displayNum}
              data={item.data as VisitData}
              onDelete={handleDeleteVisit}
              onDeleteTreatment={handleDeleteTreatment}
              onSetUnitPrice={state.treatment.setUnitPrice}
              onSetStatus={state.treatment.setTreatmentStatus}
              onOpenNote={handleOpenTreatmentNote}
            />
          ) : (
            <HealingCard
              key={item.id}
              healingId={item.id}
              visitNum={item.displayNum}
              days={(item.data as any).days}
              onDelete={handleDeleteHealing}
              onSetDays={state.treatment.setHealingDays}
            />
          )
        )}
      </div>

      {/* Summary Card */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-200 text-[13px] font-semibold text-slate-900 bg-slate-50">
          <LayoutList size={14} className="text-primary-600" />
          Treatment Plan Summary
        </div>

        <div className="grid grid-cols-2 gap-0 p-4">
          {/* Notes */}
          <div className="pr-4 border-r border-slate-200">
            <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">
              Plan Notes
            </div>
            <textarea
              rows={5}
              placeholder="Enter treatment plan notes..."
              value={state.treatment.state.planNotes}
              onChange={(e) => state.treatment.setPlanNotes(e.target.value)}
              className="w-full border border-slate-200 rounded px-2 py-2 text-[12px] text-slate-700 resize-y outline-none focus:border-primary-600"
            />
          </div>

          {/* Billing */}
          <div className="pl-4">
            <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">
              Billing Breakdown
            </div>

            <div className="space-y-2 text-[12px]">
              <div className="flex justify-between">
                <span className="text-slate-600">Previous Due</span>
                <span className="font-semibold text-slate-900">
                  {formatCurrency(previousDue)}
                </span>
              </div>

              <div className="flex justify-between">
                <span className="text-slate-600">Subtotal</span>
                <span className="font-semibold text-slate-900">
                  {formatCurrency(state.treatment.subtotal)}
                </span>
              </div>

              <div className="flex justify-between">
                <span className="text-slate-600">Discount</span>
              </div>

              <div className="flex gap-2 mb-3">
                <input
                  type="number"
                  min="0"
                  value={state.treatment.state.discountValue}
                  onChange={(e) =>
                    state.treatment.setDiscount(
                      parseFloat(e.target.value) || 0,
                      state.treatment.state.discountType
                    )
                  }
                  className="flex-1 border border-slate-200 rounded px-2 py-1 text-[11px] outline-none focus:border-primary-600"
                />
                <select
                  value={state.treatment.state.discountType}
                  onChange={(e) =>
                    state.treatment.setDiscount(
                      state.treatment.state.discountValue,
                      e.target.value as "percent" | "amount"
                    )
                  }
                  className="border border-slate-200 rounded px-2 py-1 text-[11px] bg-white outline-none"
                >
                  <option value="percent">%</option>
                  <option value="amount">৳</option>
                </select>
              </div>

              {investigationBill && (
                <div className="flex justify-between">
                  <span className="text-slate-600">Investigations done here</span>
                  <span className="font-semibold text-slate-900">{formatCurrency(investigationBill.netAmount)}</span>
                </div>
              )}

              <div className="bg-primary-600 text-white rounded px-3 py-2 mt-2">
                <div className="text-[11px] font-semibold">Final Total</div>
                <div className="text-[16px] font-bold mt-1">
                  {formatCurrency((previousDue + state.treatment.subtotal - state.treatment.discAmount + (investigationBill?.netAmount ?? 0)))}
                </div>
              </div>

              {/* Total Paid */}
              <div className="flex justify-between mt-3 pt-3 border-t border-slate-200">
                <span className="text-slate-600 font-medium">Total Paid</span>
                <span className="font-semibold text-emerald-600">
                  {formatCurrency(totalPayments)}
                </span>
              </div>

              {/* Total Due */}
              <div className="bg-red-50 border border-red-200 rounded px-3 py-2 mt-2">
                <div className="text-[11px] font-semibold text-red-900">Total Due</div>
                <div className="text-[16px] font-bold mt-1 text-red-600">
                  {formatCurrency(Math.max(0, previousDue + state.treatment.subtotal - state.treatment.discAmount + (investigationBill?.netAmount ?? 0) - totalPayments))}
                </div>
              </div>

              {/* Payment Buttons */}
              <div className="flex gap-2 mt-4">
                <button
                  onClick={() => setShowAddPaymentModal(true)}
                  className="flex-1 flex items-center justify-center gap-2 bg-emerald-600 text-white rounded px-3 py-2 text-[12px] font-semibold hover:bg-emerald-700 transition-colors"
                >
                  <DollarSign size={14} /> Add Payment
                </button>
                <button
                  onClick={async () => {
                    if (appointmentId) {
                      await fetchPayments();
                      setShowViewPaymentsModal(true);
                    }
                  }}
                  className="flex-1 flex items-center justify-center gap-2 bg-slate-600 text-white rounded px-3 py-2 text-[12px] font-semibold hover:bg-slate-700 transition-colors"
                >
                  <LayoutList size={14} /> View Payments
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Add Payment Modal */}
      {showAddPaymentModal && appointmentId && (
        <AddPaymentModal
          appointmentId={appointmentId}
          onClose={() => setShowAddPaymentModal(false)}
          onSuccess={() => {
            setShowAddPaymentModal(false);
            // Refresh payments and previous due
            fetchPayments();
            fetchPreviousDue();
          }}
        />
      )}

      {/* View Payments Modal */}
      {showViewPaymentsModal && (
        <ViewPaymentsModal
          payments={payments}
          onClose={() => setShowViewPaymentsModal(false)}
          onChanged={() => {
            fetchPayments();
            fetchPreviousDue();
          }}
        />
      )}

      {noteModal && (
        <TreatmentNoteModal
          title={noteModal.name}
          current={noteModal.mode === "edit" ? noteModal.current : ""}
          onSave={(note) => {
            if (noteModal.mode === "add") {
              state.treatment.addTreatmentWithNote(noteModal.name, note);
            } else {
              state.treatment.setTreatmentNote(noteModal.visitId, noteModal.treatmentId, note);
            }
          }}
          onClose={() => setNoteModal(null)}
        />
      )}
    </div>
  );
}

function VisitCard({
  visitId,
  visitNum,
  data,
  onDelete,
  onDeleteTreatment,
  onSetUnitPrice,
  onSetStatus,
  onOpenNote,
}: {
  visitId: string;
  visitNum: number;
  data: VisitData;
  onDelete: (id: string) => void;
  onDeleteTreatment: (visitId: string, treatmentId: number) => void;
  onSetUnitPrice: (visitId: string, treatmentId: number, price: number) => void;
  onSetStatus: (visitId: string, treatmentId: number, status?: TreatmentStatus) => void;
  onOpenNote: (visitId: string, treatmentId: number, name: string, current: string) => void;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-lg p-4">
      <div className="flex items-center justify-between mb-3">
        <h4 className="text-[13px] font-semibold text-slate-900">
          Visit {visitNum}
        </h4>
        <button
          onClick={() => onDelete(visitId)}
          className="text-red-500 hover:text-red-700"
        >
          <Trash2 size={14} />
        </button>
      </div>

      <div className="space-y-2">
        {data.treatments.length === 0 ? (
          <p className="text-[12px] text-slate-500 italic">No treatments added</p>
        ) : (
          data.treatments
            .filter(t => t.name && t.name.trim().length > 0 && t.teeth && t.teeth.length > 0)
            .map((treatment) => (
            <div
              key={treatment.id}
              onClick={() => {
                console.log("Treatment item clicked:", treatment.id);
                onDeleteTreatment(visitId, treatment.id);
              }}
              className="flex items-center justify-between bg-slate-50 p-3 rounded cursor-pointer hover:bg-red-50 transition-colors select-none"
            >
              <div className="flex-1 pointer-events-none">
                <p className="text-[12px] font-medium text-slate-900">
                  {treatment.name || "(Unnamed)"}
                </p>
                <p className="text-[11px] text-slate-600">
                  Teeth: {treatment.teeth.join(", ")} ({treatment.qty} teeth)
                </p>
                {treatment.note && (
                  <p className="text-[11px] text-slate-500 mt-1">
                    Note: {treatment.note}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2">
                <select
                  aria-label={`Status of ${treatment.name}`}
                  title="Unfinished work is shown again at the patient's next visit"
                  value={treatment.status || (visitNum > 1 ? "planned" : "completed")}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => onSetStatus(visitId, treatment.id, e.target.value as TreatmentStatus)}
                  className="rounded border border-slate-200 bg-white px-1.5 py-1 text-[11px] outline-none focus:border-primary-600"
                >
                  <option value="completed">Done</option>
                  <option value="in_progress">In progress</option>
                  <option value="planned">Planned</option>
                  <option value="discontinued">Discontinued</option>
                </select>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenNote(visitId, treatment.id, treatment.name, treatment.note || "");
                  }}
                  className="text-slate-600 hover:text-slate-800"
                  aria-label="Edit note"
                >
                  <StickyNote size={12} />
                </button>
                <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                  <DollarSign size={12} className="text-slate-600" />
                  <input
                    type="number"
                    min="0"
                    value={treatment.unitPrice}
                    onChange={(e) =>
                      onSetUnitPrice(
                        visitId,
                        treatment.id,
                        parseFloat(e.target.value) || 0
                      )
                    }
                    placeholder="Price"
                    className="w-16 border border-slate-200 rounded px-2 py-1 text-[11px] outline-none focus:border-primary-600"
                  />
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteTreatment(visitId, treatment.id);
                  }}
                  className="text-red-500 hover:text-red-700"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function HealingCard({
  healingId,
  visitNum,
  days,
  onDelete,
  onSetDays,
}: {
  healingId: string;
  visitNum: number;
  days: number;
  onDelete: (id: string) => void;
  onSetDays: (id: string, days: number) => void;
}) {
  return (
    <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-4">
      <div className="flex items-center justify-between">
        <div>
          <h4 className="text-[13px] font-semibold text-emerald-900">
            Healing Period (Visit {visitNum})
          </h4>
          <p className="text-[12px] text-emerald-700 mt-1">
            <span className="font-medium">Duration:</span>
            <input
              type="number"
              min="1"
              max="365"
              value={days}
              onChange={(e) =>
                onSetDays(healingId, parseInt(e.target.value) || 15)
              }
              className="w-16 ml-2 border border-emerald-300 rounded px-2 py-1 text-[11px] bg-white outline-none focus:border-emerald-600"
            />
            days
          </p>
        </div>
        <button
          onClick={() => onDelete(healingId)}
          className="text-red-500 hover:text-red-700"
        >
          <Trash2 size={14} />
        </button>
      </div>
    </div>
  );
}
