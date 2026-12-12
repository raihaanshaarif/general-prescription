"use client";
import { useReducer, useCallback } from "react";
import type { DiagnosisState } from "./types";

// All permanent teeth numbers (1-32)
const ALL_TEETH = Array.from({ length: 32 }, (_, i) => i + 1);

type Action =
  | { type: "TOGGLE_TOOTH"; num: number }
  | { type: "SELECT_ALL" }
  | { type: "DESELECT_ALL" }
  | { type: "UNDO" }
  | { type: "REDO" }
  | { type: "RESET" }
  | { type: "ADD_CONDITION"; condition: string }
  | { type: "ADD_CONDITION_TO_SELECTED"; condition: string }
  | { type: "ADD_CONDITIONS_TO_TOOTH"; num: number; conditions: string[] }
  | { type: "REMOVE_CONDITION"; num: number; condition: string }
  | { type: "SET_NOTE"; num: number; note: string }
  | { type: "DELETE_NOTE"; num: number }
  | { type: "ADD_TAG"; tag: string }
  | { type: "REMOVE_TAG"; tag: string }
  | { type: "SET_DIAG_NAME"; name: string }
  | { type: "INITIALIZE_FROM_DATA"; state: DiagnosisState };

function cloneSet(s: Set<string>) {
  return new Set(s);
}

const initialState: DiagnosisState = {
  selected: new Set(),
  conditions: {},
  notes: {},
  generalTags: [],
  diagName: "",
  history: [],
  future: [],
};

function reducer(state: DiagnosisState, action: Action): DiagnosisState {
  switch (action.type) {
    case "TOGGLE_TOOTH": {
      const key = String(action.num);
      const prev = cloneSet(state.selected);
      const next = new Set<string>();
      if (!prev.has(key)) {
        next.add(key); // single-select only
      }
      return {
        ...state,
        selected: next,
        history: [...state.history, prev],
        future: [],
      };
    }

    case "SELECT_ALL": {
      const prev = cloneSet(state.selected);
      const next = new Set(ALL_TEETH.map(String));
      return {
        ...state,
        selected: next,
        history: [...state.history, prev],
        future: [],
      };
    }

    case "DESELECT_ALL": {
      const prev = cloneSet(state.selected);
      return {
        ...state,
        selected: new Set(),
        history: [...state.history, prev],
        future: [],
      };
    }

    case "UNDO": {
      if (!state.history.length) return state;
      const history = [...state.history];
      const prev = history.pop()!;
      return {
        ...state,
        selected: prev,
        history,
        future: [cloneSet(state.selected), ...state.future],
      };
    }

    case "REDO": {
      if (!state.future.length) return state;
      const future = [...state.future];
      const next = future.shift()!;
      return {
        ...state,
        selected: next,
        history: [...state.history, cloneSet(state.selected)],
        future,
      };
    }

    case "RESET":
      return {
        ...initialState,
        conditions: {},
        notes: {},
        generalTags: [],
        selected: new Set(),
        history: [],
        future: [],
      };

    case "ADD_CONDITION": {
      if (!state.selected.size) return state;
      const conditions = { ...state.conditions };
      state.selected.forEach((key) => {
        const arr = conditions[key] ? [...conditions[key]] : [];
        if (!arr.includes(action.condition)) arr.push(action.condition);
        conditions[key] = arr;
      });
      return { ...state, conditions, selected: new Set() };
    }

    case "ADD_CONDITIONS_TO_TOOTH": {
      const key = String(action.num);
      const merged = [...(state.conditions[key] || [])];
      action.conditions.forEach((c) => {
        if (!merged.includes(c)) merged.push(c);
      });
      if (!merged.length) return state;
      return { ...state, conditions: { ...state.conditions, [key]: merged } };
    }

    case "REMOVE_CONDITION": {
      const key = String(action.num);
      const arr = (state.conditions[key] || []).filter(
        (c) => c !== action.condition
      );
      const conditions = { ...state.conditions };
      if (arr.length) conditions[key] = arr;
      else delete conditions[key];
      return { ...state, conditions };
    }

    case "SET_NOTE":
      return {
        ...state,
        notes: { ...state.notes, [String(action.num)]: action.note },
      };

    case "DELETE_NOTE": {
      const notes = { ...state.notes };
      delete notes[String(action.num)];
      return { ...state, notes };
    }

    case "ADD_TAG":
      if (state.generalTags.includes(action.tag)) return state;
      return { ...state, generalTags: [...state.generalTags, action.tag] };

    case "REMOVE_TAG":
      return {
        ...state,
        generalTags: state.generalTags.filter((t) => t !== action.tag),
      };

    case "SET_DIAG_NAME":
      return { ...state, diagName: action.name };

    case "INITIALIZE_FROM_DATA":
      // Only initialize if current state is empty (first mount)
      return state.selected.size === 0 ? action.state : state;

    default:
      return state;
  }
}

export function useDiagnosisState(initialData?: DiagnosisState) {
  const [state, dispatch] = useReducer(reducer, initialData || initialState);

  // Initialize from data on mount (only if initialData provided)
  const initialize = useCallback(
    (data: DiagnosisState) => {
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
  const undo = useCallback(() => dispatch({ type: "UNDO" }), []);
  const redo = useCallback(() => dispatch({ type: "REDO" }), []);
  const resetAll = useCallback(() => dispatch({ type: "RESET" }), []);
  const addCondition = useCallback(
    (condition: string) => dispatch({ type: "ADD_CONDITION", condition }),
    []
  );
  const addConditionsToTooth = useCallback(
    (num: number, conditions: string[]) =>
      dispatch({ type: "ADD_CONDITIONS_TO_TOOTH", num, conditions }),
    []
  );
  const removeCondition = useCallback(
    (num: number, condition: string) =>
      dispatch({ type: "REMOVE_CONDITION", num, condition }),
    []
  );
  const setNote = useCallback(
    (num: number, note: string) => dispatch({ type: "SET_NOTE", num, note }),
    []
  );
  const deleteNote = useCallback(
    (num: number) => dispatch({ type: "DELETE_NOTE", num }),
    []
  );
  const addTag = useCallback(
    (tag: string) => dispatch({ type: "ADD_TAG", tag }),
    []
  );
  const removeTag = useCallback(
    (tag: string) => dispatch({ type: "REMOVE_TAG", tag }),
    []
  );
  const setDiagName = useCallback(
    (name: string) => dispatch({ type: "SET_DIAG_NAME", name }),
    []
  );

  return {
    state,
    initialize,
    toggleTooth,
    selectAll,
    deselectAll,
    undo,
    redo,
    resetAll,
    addCondition,
    addConditionsToTooth,
    removeCondition,
    setNote,
    deleteNote,
    addTag,
    removeTag,
    setDiagName,
  };
}
