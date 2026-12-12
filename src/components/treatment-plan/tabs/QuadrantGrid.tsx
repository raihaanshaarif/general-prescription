"use client";
import { ArrowLeft, Pencil, StickyNote } from "lucide-react";
import clsx from "clsx";

interface Props {
  label:       string;
  teeth:       number[];
  selected:    Set<string>;
  conditions:  Record<string, string[]>;
  notes:       Record<string, string>;
  onToggle:    (num: number) => void;
  onOpenNote:  (num: number) => void;
  onRemoveCond:(num: number, cond: string) => void;
  onDeleteNote:(num: number) => void;
}

function QCell({ num, selected, conds, note, onToggle, onOpenNote, onRemoveCond, onDeleteNote }: {
  num:          number;
  selected:     boolean;
  conds:        string[];
  note:         string;
  onToggle:     (n: number) => void;
  onOpenNote:   (n: number) => void;
  onRemoveCond: (n: number, c: string) => void;
  onDeleteNote: (n: number) => void;
}) {
  const hasCond = conds.length > 0;

  return (
    <div
      className={clsx(
        "group border rounded-[6px] p-[10px_8px_8px] flex flex-col gap-[6px] cursor-pointer relative transition-colors min-h-[90px]",
        selected || hasCond
          ? "border-primary-600 bg-primary-50"
          : "border-slate-200 bg-white hover:border-primary-600 hover:bg-primary-50"
      )}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest(".no-toggle")) return;
        onToggle(num);
      }}
    >
      {/* Top row: number + add-note button */}
      <div className="flex items-center justify-between w-full">
        <span className={clsx(
          "text-[13px] font-bold leading-none",
          selected || hasCond ? "text-primary-600" : "text-slate-600"
        )}>
          {num}
        </span>
        {/* + button — only visible on hover */}
        <button
          className="no-toggle w-5 h-5 rounded-full bg-primary-600 text-white flex items-center justify-center text-[16px] leading-none opacity-0 group-hover:opacity-100 scale-75 group-hover:scale-100 transition-all hover:bg-primary-700 shrink-0"
          title="Add note"
          onClick={(e) => { e.stopPropagation(); onOpenNote(num); }}
        >
          +
        </button>
      </div>

      {/* Condition tags */}
      {conds.length > 0 && (
        <div className="flex flex-col gap-[3px] w-full no-toggle">
          {conds.map(c => (
            <div
              key={c}
              className="flex items-center justify-between bg-primary-50 border border-primary-200 rounded-[3px] px-[6px] py-[2px] text-[10px] text-primary-700"
            >
              <span>{c}</span>
              <button
                className="text-slate-400 hover:text-red-600 text-[11px] leading-none ml-1"
                onClick={(e) => { e.stopPropagation(); onRemoveCond(num, c); }}
                title="Remove"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Note chip */}
      {note && (
        <div className="flex items-start gap-[5px] bg-amber-50 border border-amber-300 rounded-[4px] px-[6px] py-1 text-[10px] text-amber-900 w-full break-words no-toggle">
          <StickyNote size={10} className="text-amber-600 shrink-0 mt-[1px]" />
          <span className="flex-1 leading-[1.4]">{note}</span>
          <button
            title="Edit note"
            className="text-slate-400 hover:text-primary-600 shrink-0"
            onClick={(e) => { e.stopPropagation(); onOpenNote(num); }}
          >
            <Pencil size={9} />
          </button>
          <button
            title="Delete note"
            className="text-slate-400 hover:text-red-600 text-[13px] leading-none shrink-0"
            onClick={(e) => { e.stopPropagation(); onDeleteNote(num); }}
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}

export default function QuadrantGrid({
  label, teeth, selected, conditions, notes,
  onToggle, onOpenNote, onRemoveCond, onDeleteNote,
}: Props) {
  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-card">
      {/* Header pill */}
      <div className="m-3 mb-2 inline-flex items-center gap-[6px] bg-primary-50 text-primary-800 ring-1 ring-inset ring-primary-600/20 px-3 py-1 rounded-full text-[11px] font-semibold uppercase tracking-[0.05em]">
        <ArrowLeft size={10} />
        {label}
      </div>

      {/* 4-column grid */}
      <div className="grid grid-cols-4 gap-2 px-3 pb-4">
        {teeth.map(num => (
          <QCell
            key={num}
            num={num}
            selected={selected.has(String(num))}
            conds={conditions[String(num)] || []}
            note={notes[String(num)] || ""}
            onToggle={onToggle}
            onOpenNote={onOpenNote}
            onRemoveCond={onRemoveCond}
            onDeleteNote={onDeleteNote}
          />
        ))}
      </div>
    </div>
  );
}
