"use client";

import { useState } from "react";
import clsx from "clsx";
import { X } from "lucide-react";

/**
 * Chips with a free-text input. While the field is in use a small panel floats under it: the
 * groups in one scrolling row, and the suggestions listed below. Other fields stay one clean line. Up/Down move through the suggestions.
 * Enter adds the highlighted suggestion, or what was typed (comma too); Backspace on an empty input marks the last chip, and a second Backspace removes it.
 * When the options have groups (Pain, Gums ...), the groups are listed too: clicking one shows
 * everything in it, so a long list can be browsed without typing. Typing searches every group.
 * Clicking a chip edits it (e.g. to add "on 36, 37"): Enter or clicking away saves, Escape
 * cancels, and clearing the text removes it. Only this prescription changes, never the list.
 */
export function TagInput({
  id,
  label,
  items,
  options,
  onChange,
  placeholder = "Type or pick…",
  tone = "primary",
  groups,
  rows = false,
}: {
  id: string;
  label: string;
  items: string[];
  options: string[];
  onChange: (items: string[]) => void;
  placeholder?: string;
  tone?: "primary" | "alert" | "neutral";
  /** Option → the group it belongs to */
  groups?: Record<string, string>;
  /** Long items (advice lines): one per row instead of pills side by side */
  rows?: boolean;
}) {
  const [text, setText] = useState("");
  const [group, setGroup] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  // Suggestion picked with the arrow keys; -1 is none
  const [hi, setHi] = useState(-1);
  // The chip being edited, and its text while editing
  const [editing, setEditing] = useState<{ index: number; text: string } | null>(null);
  // The last chip, marked by one Backspace and removed by the next
  const [armed, setArmed] = useState(false);

  const startEdit = (index: number) => setEditing({ index, text: items[index] });
  const saveEdit = () => {
    if (!editing) return;
    const value = editing.text.trim().replace(/\s+/g, " ");
    setEditing(null);
    if (value === items[editing.index]) return;
    // Cleared: remove it. Same as another chip: keep just the other one.
    const clash = items.some((item, i) => i !== editing.index && item.toLowerCase() === value.toLowerCase());
    if (!value || clash) onChange(items.filter((_, i) => i !== editing.index));
    else onChange(items.map((item, i) => (i === editing.index ? value : item)));
  };
  // Groups in the order their first option appears; only worth showing when there are several
  const groupNames = groups ? Array.from(new Set(options.map((o) => groups[o]).filter(Boolean))) : [];
  const browsing = groupNames.length > 1;

  const has = (value: string) => items.some((i) => i.toLowerCase() === value.toLowerCase());

  const add = (raw: string) => {
    const value = raw.trim();
    setText("");
    setHi(-1);
    if (!value || has(value)) return;
    onChange([...items, value]);
  };

  const query = text.trim().toLowerCase();
  // Typing searches everything; otherwise the open group in full, or the first few of the list
  const inGroup = browsing && group && !query;
  const suggestions = options
    .filter((o) => !has(o) && (query ? o.toLowerCase().includes(query) : !inGroup || groups?.[o] === group))
    .slice(0, query ? 20 : 60);

  const chipTone = {
    primary: "bg-primary-50 text-primary-800 dark:bg-primary-500/15 dark:text-primary-200",
    alert: "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300",
    neutral: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
  }[tone];

  return (
    <div
      className="relative"
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          setFocused(false);
          setHi(-1);
        }
      }}
    >
      <label htmlFor={id} className="rx-label">
        {label}
      </label>
      <div className="flex min-h-[38px] flex-wrap items-center gap-1.5 rounded-md border border-slate-300 bg-white p-1.5 focus-within:border-primary-500 focus-within:ring-2 focus-within:ring-primary-500/20 dark:border-slate-700 dark:bg-slate-900">
        {items.map((item, i) =>
          editing?.index === i ? (
            <input
              key={`edit-${i}`}
              autoFocus
              value={editing.text}
              onChange={(e) => setEditing({ index: i, text: e.target.value })}
              onFocus={(e) => {
                const end = e.target.value.length;
                e.target.setSelectionRange(end, end);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  saveEdit();
                  document.getElementById(id)?.focus();
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  setEditing(null);
                }
              }}
              onBlur={saveEdit}
              aria-label={`Edit ${item}`}
              size={Math.max(12, editing.text.length + 2)}
              className={clsx("max-w-full rounded-full border border-primary-400 px-2.5 py-0.5 text-[12px] outline-none ring-2 ring-primary-500/20", chipTone)}
            />
          ) : (
          <span key={`${item}-${i}`} className={clsx("inline-flex items-center gap-1 py-0.5 pl-2.5 pr-0.5 text-[12px]", rows ? "w-full justify-between rounded-md" : "rounded-full", chipTone, armed && i === items.length - 1 && "ring-2 ring-red-400")}>
            <button
              type="button"
              onClick={() => startEdit(i)}
              title="Click to edit, e.g. add the duration or side"
              className="cursor-text text-left"
            >
              {item}
            </button>
            <button
              type="button"
              onClick={() => onChange(items.filter((_, idx) => idx !== i))}
              aria-label={`Remove ${item}`}
              className="inline-flex h-6 w-6 items-center justify-center rounded-full opacity-60 hover:bg-black/10 hover:opacity-100"
            >
              <X size={12} aria-hidden />
            </button>
          </span>
          )
        )}
        <input
          id={id}
          type="text"
          value={text}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={focused && suggestions.length > 0}
          aria-controls={`${id}-list`}
          aria-activedescendant={focused && hi >= 0 ? `${id}-opt-${hi}` : undefined}
          onChange={(e) => {
            setText(e.target.value);
            setHi(-1);
            setFocused(true);
            setArmed(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" && suggestions.length > 0) {
              e.preventDefault();
              setHi(Math.min(hi + 1, suggestions.length - 1));
            } else if (e.key === "ArrowUp" && hi >= 0) {
              e.preventDefault();
              setHi(hi - 1);
            } else if (e.key === "Enter" && suggestions[hi]) {
              e.preventDefault();
              add(suggestions[hi]);
            } else if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              add(text);
            } else if (e.key === "Escape") {
              setFocused(false);
            } else if (e.key === "Backspace" && !text && items.length > 0) {
              if (armed) {
                onChange(items.slice(0, -1));
                setArmed(false);
              } else setArmed(true);
              return;
            }
            setArmed(false);
          }}
          onBlur={() => {
            setArmed(false);
            add(text);
          }}
          placeholder={placeholder}
          className="min-w-[120px] flex-1 border-0 bg-transparent px-1 py-0.5 text-[12.5px] text-slate-800 outline-none placeholder:text-slate-400 focus:ring-0 dark:text-slate-100"
        />
      </div>
      {/* Floats over the page, so nothing below jumps when a field opens */}
      {focused && (browsing || suggestions.length > 0) && (
        <div
          onMouseDown={(e) => e.preventDefault()}
          className="absolute inset-x-0 top-full z-30 mt-1 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900"
        >
          {browsing && (
            <div className="flex gap-1 overflow-x-auto border-b border-slate-100 px-2 py-1.5 [scrollbar-width:thin] dark:border-slate-800" role="group" aria-label={`${label} groups`}
              // A mouse wheel moves along the row of groups
              onWheel={(e) => (e.currentTarget.scrollLeft += e.deltaY)}
            >
              {[null, ...groupNames].map((g) => {
                const on = !query && group === g;
                return (
                  <button
                    key={g ?? "all"}
                    type="button"
                    onClick={() => {
                      setGroup(g);
                      setText("");
                      setHi(-1);
                    }}
                    aria-pressed={on}
                    className={clsx(
                      "shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium capitalize transition-colors",
                      on ? "bg-primary-600 text-white" : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                    )}
                  >
                    {g ?? "All"}
                  </button>
                );
              })}
            </div>
          )}
          {suggestions.length > 0 ? (
            <div id={`${id}-list`} role="listbox" aria-label={label} className={clsx("grid max-h-44 gap-x-1 overflow-y-auto p-1", rows ? "grid-cols-1" : "grid-cols-2")}>
              {suggestions.map((s, i) => (
                <button
                  key={s}
                  id={`${id}-opt-${i}`}
                  role="option"
                  aria-selected={i === hi}
                  tabIndex={-1}
                  type="button"
                  ref={i === hi ? (el) => el?.scrollIntoView({ block: "nearest" }) : undefined}
                  onClick={() => add(s)}
                  title={s}
                  className={clsx(
                    "rounded px-2 py-1 text-left text-[12px]",
                    !rows && "truncate",
                    i === hi
                      ? "bg-primary-600 text-white"
                      : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  )}
                >
                  {s}
                </button>
              ))}
            </div>
          ) : (
            <p className="px-3 py-2 text-[12px] text-slate-500">{query ? "Not in the list. Press Enter to add it as typed." : "Everything in this group is already added."}</p>
          )}
        </div>
      )}
    </div>
  );
}
