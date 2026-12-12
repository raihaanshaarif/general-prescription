"use client";
import { useReducer, useCallback } from "react";
import type {
  TreatmentState,
  TimelineItem,
  TreatmentItem,
  TreatmentStatus,
  VisitData,
} from "./types";

// All permanent teeth numbers (1-32)
const ALL_TEETH = Array.from({ length: 32 }, (_, i) => i + 1);

type Action =
  | { type: "TOGGLE_TOOTH"; num: number }
  | { type: "SELECT_ALL" }
  | { type: "DESELECT_ALL" }
  | { type: "RESET" }
  | { type: "ADD_VISIT" }
  | { type: "DELETE_VISIT"; id: string }
  | { type: "ADD_HEALING" }
  | { type: "DELETE_HEALING"; id: string }
  | { type: "SET_HEALING_DAYS"; id: string; days: number }
  | { type: "ADD_TREATMENT"; name: string; note?: string }
  | { type: "DELETE_TREATMENT"; visitId: string; treatmentId: number }
  | { type: "SET_UNIT_PRICE"; visitId: string; treatmentId: number; price: number }
  | { type: "SET_TREATMENT_NOTE"; visitId: string; treatmentId: number; note: string }
  | { type: "ADD_TREATMENT_FOR_TEETH"; name: string; teeth: number[]; status?: TreatmentStatus }
  | { type: "SET_TREATMENT_STATUS"; visitId: string; treatmentId: number; status?: TreatmentStatus }
  | { type: "SET_DISCOUNT"; value: number; discountType: "percent" | "amount" }
  | { type: "SET_PLAN_NOTES"; notes: string }
  | { type: "INITIALIZE_FROM_DATA"; state: TreatmentState };

function makeVisit(id: number): TimelineItem {
  return {
    type: "visit",
    id: `v${id}`,
    data: {
      treatments: [],
      createdAt: new Date().toISOString(),
    } as VisitData,
  };
}

const initialState: TreatmentState = {
  selected: new Set(),
  timeline: [makeVisit(1)],
  nextVisitId: 2,
  nextHealingId: 1,
  nextTreatmentId: 1,
  discountValue: 0,
  discountType: "percent",
  planNotes: "",
};

function reducer(state: TreatmentState, action: Action): TreatmentState {
  switch (action.type) {
    case "TOGGLE_TOOTH": {
      const key = String(action.num);
      const next = new Set(state.selected);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return { ...state, selected: next };
    }

    case "SELECT_ALL":
      return { ...state, selected: new Set(ALL_TEETH.map(String)) };

    case "DESELECT_ALL":
      return { ...state, selected: new Set() };

    case "RESET":
      return {
        ...initialState,
        timeline: [makeVisit(1)],
        nextVisitId: 2,
      };

    case "ADD_VISIT":
      return {
        ...state,
        timeline: [...state.timeline, makeVisit(state.nextVisitId)],
        nextVisitId: state.nextVisitId + 1,
      };

    case "DELETE_VISIT":
      return {
        ...state,
        timeline: state.timeline.filter((i) => i.id !== action.id),
      };

    case "ADD_HEALING":
      return {
        ...state,
        timeline: [
          ...state.timeline,
          {
            type: "healing",
            id: `h${state.nextHealingId}`,
            data: { days: 15 },
          },
        ],
        nextHealingId: state.nextHealingId + 1,
      };

    case "DELETE_HEALING":
      return {
        ...state,
        timeline: state.timeline.filter((i) => i.id !== action.id),
      };

    case "SET_HEALING_DAYS":
      return {
        ...state,
        timeline: state.timeline.map((i) =>
          i.id === action.id && i.type === "healing"
            ? { ...i, data: { days: action.days } }
            : i
        ),
      };

    case "ADD_TREATMENT": {
      const selectedTeeth = Array.from(state.selected)
        .map(Number)
        .sort((a, b) => a - b);
      if (!selectedTeeth.length) return state;

      let timeline = [...state.timeline];
      const visits = timeline.filter((i) => i.type === "visit");
      let nextVisitId = state.nextVisitId;

      if (!visits.length) {
        timeline = [...timeline, makeVisit(state.nextVisitId)];
        nextVisitId++;
      }

      const lastVisitIdx = [...timeline].reverse().findIndex((i) => i.type === "visit");
      const lastVisitAbsIdx = timeline.length - 1 - lastVisitIdx;

      const newItem: TreatmentItem = {
        id: state.nextTreatmentId,
        name: action.name,
        teeth: selectedTeeth,
        qty: selectedTeeth.length,
        unitPrice: 0,
        note: action.note,
      };

      const updated = timeline.map((item, idx) => {
        if (idx !== lastVisitAbsIdx || item.type !== "visit") return item;
        return {
          ...item,
          data: {
            ...item.data,
            treatments: [...(item.data as VisitData).treatments, newItem],
          },
        };
      });

      return {
        ...state,
        timeline: updated,
        nextVisitId,
        nextTreatmentId: state.nextTreatmentId + 1,
        selected: new Set(),
      };
    }

    case "DELETE_TREATMENT":
      return {
        ...state,
        timeline: state.timeline.map((item) =>
          item.id === action.visitId && item.type === "visit"
            ? {
                ...item,
                data: {
                  ...(item.data as VisitData),
                  treatments: (item.data as VisitData).treatments.filter(
                    (t) => t.id !== action.treatmentId
                  ),
                },
              }
            : item
        ),
      };

    case "SET_UNIT_PRICE":
      return {
        ...state,
        timeline: state.timeline.map((item) =>
          item.id === action.visitId && item.type === "visit"
            ? {
                ...item,
                data: {
                  ...(item.data as VisitData),
                  treatments: (item.data as VisitData).treatments.map((t) =>
                    t.id === action.treatmentId
                      ? { ...t, unitPrice: action.price }
                      : t
                  ),
                },
              }
            : item
        ),
      };

    case "ADD_TREATMENT_FOR_TEETH": {
      if (!action.teeth.length) return state;
      let timeline = [...state.timeline];
      let nextVisitId = state.nextVisitId;
      if (!timeline.some((i) => i.type === "visit")) {
        timeline = [...timeline, makeVisit(nextVisitId)];
        nextVisitId++;
      }
      // Goes into the first visit of this plan: it is the work being done today
      const firstVisitIdx = timeline.findIndex((i) => i.type === "visit");
      const newItem: TreatmentItem = {
        id: state.nextTreatmentId,
        name: action.name,
        teeth: [...action.teeth].sort((a, b) => a - b),
        qty: action.teeth.length,
        unitPrice: 0,
        status: action.status,
      };
      return {
        ...state,
        timeline: timeline.map((item, idx) =>
          idx === firstVisitIdx && item.type === "visit"
            ? { ...item, data: { ...item.data, treatments: [...(item.data as VisitData).treatments, newItem] } }
            : item
        ),
        nextVisitId,
        nextTreatmentId: state.nextTreatmentId + 1,
      };
    }

    case "SET_TREATMENT_STATUS":
      return {
        ...state,
        timeline: state.timeline.map((item) =>
          item.id === action.visitId && item.type === "visit"
            ? {
                ...item,
                data: {
                  ...(item.data as VisitData),
                  treatments: (item.data as VisitData).treatments.map((t) =>
                    t.id === action.treatmentId ? { ...t, status: action.status } : t
                  ),
                },
              }
            : item
        ),
      };

    case "SET_TREATMENT_NOTE":
      return {
        ...state,
        timeline: state.timeline.map((item) =>
          item.id === action.visitId && item.type === "visit"
            ? {
                ...item,
                data: {
                  ...(item.data as VisitData),
                  treatments: (item.data as VisitData).treatments.map((t) =>
                    t.id === action.treatmentId
                      ? { ...t, note: action.note }
                      : t
                  ),
                },
              }
            : item
        ),
      };

    case "SET_DISCOUNT":
      return {
        ...state,
        discountValue: action.value,
        discountType: action.discountType,
      };

    case "SET_PLAN_NOTES":
      return { ...state, planNotes: action.notes };

    case "INITIALIZE_FROM_DATA":
      // Only initialize if current state is empty (first mount)
      const firstItem = state.timeline[0];
      const isEmpty = firstItem && 'treatments' in firstItem.data && firstItem.data.treatments.length === 0;
      return state.timeline.length === 1 && isEmpty ? action.state : state;

    default:
      return state;
  }
}

export function useTreatmentState(initialData?: TreatmentState) {
  const [state, dispatch] = useReducer(reducer, initialData || initialState);

  // Initialize from data on mount (only if initialData provided)
  const initialize = useCallback(
    (data: TreatmentState) => {
      dispatch({ type: "INITIALIZE_FROM_DATA", state: data });
    },
    []
  );

  const toggleTooth = useCallback(
    (num: number) => dispatch({ type: "TOGGLE_TOOTH", num }),
    []
  );
  const selectAll = useCallback(() => dispatch({ type: "SELECT_ALL" }), []);
  const deselectAll = useCallback(
    () => dispatch({ type: "DESELECT_ALL" }),
    []
  );
  const resetAll = useCallback(() => dispatch({ type: "RESET" }), []);
  const addVisit = useCallback(() => dispatch({ type: "ADD_VISIT" }), []);
  const deleteVisit = useCallback(
    (id: string) => dispatch({ type: "DELETE_VISIT", id }),
    []
  );
  const addHealing = useCallback(() => dispatch({ type: "ADD_HEALING" }), []);
  const deleteHealing = useCallback(
    (id: string) => dispatch({ type: "DELETE_HEALING", id }),
    []
  );
  const setHealingDays = useCallback(
    (id: string, days: number) =>
      dispatch({ type: "SET_HEALING_DAYS", id, days }),
    []
  );
  const addTreatment = useCallback(
    (name: string) => dispatch({ type: "ADD_TREATMENT", name }),
    []
  );
  const addTreatmentWithNote = useCallback(
    (name: string, note: string) => dispatch({ type: "ADD_TREATMENT", name, note }),
    []
  );
  const deleteTreatment = useCallback(
    (visitId: string, treatmentId: number) =>
      dispatch({ type: "DELETE_TREATMENT", visitId, treatmentId }),
    []
  );
  const setUnitPrice = useCallback(
    (visitId: string, treatmentId: number, price: number) =>
      dispatch({ type: "SET_UNIT_PRICE", visitId, treatmentId, price }),
    []
  );
  const setTreatmentNote = useCallback(
    (visitId: string, treatmentId: number, note: string) =>
      dispatch({ type: "SET_TREATMENT_NOTE", visitId, treatmentId, note }),
    []
  );
  const addTreatmentForTeeth = useCallback(
    (name: string, teeth: number[], status?: TreatmentStatus) =>
      dispatch({ type: "ADD_TREATMENT_FOR_TEETH", name, teeth, status }),
    []
  );
  const setTreatmentStatus = useCallback(
    (visitId: string, treatmentId: number, status?: TreatmentStatus) =>
      dispatch({ type: "SET_TREATMENT_STATUS", visitId, treatmentId, status }),
    []
  );
  const setDiscount = useCallback(
    (value: number, discountType: "percent" | "amount") =>
      dispatch({ type: "SET_DISCOUNT", value, discountType }),
    []
  );
  const setPlanNotes = useCallback(
    (notes: string) => dispatch({ type: "SET_PLAN_NOTES", notes }),
    []
  );

  // Billing calculations
  let subtotal = 0;
  state.timeline.forEach((item) => {
    if (item.type === "visit") {
      (item.data as VisitData).treatments.forEach((t) => {
        subtotal += t.qty * t.unitPrice;
      });
    }
  });

  const discAmount =
    state.discountType === "percent"
      ? (subtotal * state.discountValue) / 100
      : state.discountValue;
  const finalTotal = Math.max(0, subtotal - discAmount);

  return {
    state,
    initialize,
    subtotal,
    discAmount,
    finalTotal,
    toggleTooth,
    selectAll,
    deselectAll,
    resetAll,
    addVisit,
    deleteVisit,
    addHealing,
    deleteHealing,
    setHealingDays,
    addTreatment,
    addTreatmentWithNote,
    deleteTreatment,
    setUnitPrice,
    setTreatmentNote,
    addTreatmentForTeeth,
    setTreatmentStatus,
    setDiscount,
    setPlanNotes,
  };
}
