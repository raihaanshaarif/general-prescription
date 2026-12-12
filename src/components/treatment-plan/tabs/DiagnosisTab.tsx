"use client";
import { useState } from "react";
import TeethDiagram from "@/components/teeth-chart";
import CategoryBar from "./CategoryBar";
import GeneralTags from "./GeneralTags";
import QuadrantGrid from "./QuadrantGrid";
import NoteModal from "./NoteModal";
import { usePrescriptionState } from "@/lib/usePrescriptionState";
import { QUADRANTS } from "@/lib/teeth";
import type { PatientHistory, ToothMark } from "@/lib/tooth-history";
import { shortLabel } from "@/lib/tooth-history";
import { ChartLegend, ToothHistoryPanel, TodayFindings } from "../PatientHistory";

interface DiagnosisTabProps {
  state: ReturnType<typeof usePrescriptionState>;
  options: {
    diagnoses: string[];
    [key: string]: any;
  };
  teethType: "Permanent" | "Primary";
  history?: PatientHistory;
}

export default function DiagnosisTab({
  state,
  options,
  teethType,
  history,
}: DiagnosisTabProps) {
  const [noteModal, setNoteModal] = useState<number | null>(null);

  function handleCategorySelect(cat: string, opt: string) {
    if (cat === "General") {
      // Custom prompt
      if (opt === "Custom…") {
        const val = window.prompt("Enter custom condition name");
        if (val?.trim()) state.diagnosis.addTag(val.trim());
        return;
      }
      state.diagnosis.addTag(opt);
    } else {
      if (opt === "Custom…") {
        const val = window.prompt("Enter custom condition name");
        if (val?.trim()) {
          state.diagnosis.addCondition(val.trim());
        }
        return;
      }
      // addCondition automatically adds to all selected teeth
      state.diagnosis.addCondition(opt);
    }
  }

  async function handleRemoveCondition(num: number, condition: string) {
    state.diagnosis.removeCondition(num, condition);
    // Delete does NOT auto-save - requires explicit Save button click
  }

  async function handleDeleteNote(num: number) {
    state.diagnosis.deleteNote(num);
    // Delete does NOT auto-save - requires explicit Save button click
  }

  // Earlier visits: what to draw, the tag under each tooth, and the story of the selected tooth
  const hasHistory = !!history && history.visits.length > 0;
  const todayConditions = state.diagnosis.state.conditions;
  const marks: Record<string, ToothMark> | undefined = hasHistory
    ? {
        ...history!.marks,
        ...Object.fromEntries(
          Object.entries(todayConditions)
            .filter(([, list]) => list.length > 0)
            .map(([tooth, list]) => [tooth, { kind: "today" as const, label: shortLabel(list[0]) }])
        ),
      }
    : undefined;
  const selectedTeeth = Array.from(state.diagnosis.state.selected);
  const historyTooth = hasHistory && selectedTeeth.length === 1 && history!.teeth[selectedTeeth[0]] ? selectedTeeth[0] : null;
  const earlierFindings = historyTooth
    ? Array.from(new Set(history!.teeth[historyTooth].filter((e) => e.kind === "diagnosis").map((e) => e.label))).filter(
        (c) => !(todayConditions[historyTooth] || []).includes(c)
      )
    : [];

  return (
    <>
      <div className="flex flex-col gap-3">

        {hasHistory && <ChartLegend />}

        {/* ── Teeth diagram ── */}
        <TeethDiagram
          selected={state.diagnosis.state.selected}
          conditions={state.diagnosis.state.conditions}
          historyConditions={hasHistory ? history!.drawn : undefined}
          marks={marks}
          onToggle={state.diagnosis.toggleTooth}
        />

        {historyTooth && (
          <ToothHistoryPanel
            tooth={historyTooth}
            events={history!.teeth[historyTooth]}
            onAddToToday={
              earlierFindings.length
                ? () => state.diagnosis.addConditionsToTooth(Number(historyTooth), earlierFindings)
                : null
            }
            onClose={state.diagnosis.deselectAll}
          />
        )}

        {hasHistory && <TodayFindings conditions={todayConditions} onRemove={handleRemoveCondition} />}

        {/* ── Category pills ── */}
        <CategoryBar
          onSelectCondition={handleCategorySelect}
          diagnosisOptions={options.diagnoses}
        />

        {/* ── General tags ── */}
        <GeneralTags
          tags={state.diagnosis.state.generalTags}
          onAdd={state.diagnosis.addTag}
          onRemove={state.diagnosis.removeTag}
        />

        {/* ── Quadrant grids ── */}
        <div className="grid grid-cols-2 gap-3">
          {(["UR", "UL"] as const).map(key => (
            <QuadrantGrid
              key={key}
              label={QUADRANTS[key].label}
              teeth={QUADRANTS[key].teeth}
              selected={state.diagnosis.state.selected}
              conditions={state.diagnosis.state.conditions}
              notes={state.diagnosis.state.notes}
              onToggle={state.diagnosis.toggleTooth}
              onOpenNote={setNoteModal}
              onRemoveCond={handleRemoveCondition}
              onDeleteNote={handleDeleteNote}
            />
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          {(["LR", "LL"] as const).map(key => (
            <QuadrantGrid
              key={key}
              label={QUADRANTS[key].label}
              teeth={QUADRANTS[key].teeth}
              selected={state.diagnosis.state.selected}
              conditions={state.diagnosis.state.conditions}
              notes={state.diagnosis.state.notes}
              onToggle={state.diagnosis.toggleTooth}
              onOpenNote={setNoteModal}
              onRemoveCond={handleRemoveCondition}
              onDeleteNote={handleDeleteNote}
            />
          ))}
        </div>

      </div>

      {/* ── Note modal ── */}
      {noteModal !== null && (
        <NoteModal
          toothNum={noteModal}
          current={state.diagnosis.state.notes[String(noteModal)] ?? ""}
          onSave={note => note ? state.diagnosis.setNote(noteModal, note) : state.diagnosis.deleteNote(noteModal)}
          onClose={() => setNoteModal(null)}
        />
      )}
    </>
  );
}
