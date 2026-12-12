"use client";

import { useState } from "react";
import clsx from "clsx";

/**
 * Chips with a free-text input and one-click suggestions underneath.
 * Enter or comma adds what was typed; Backspace on an empty input removes the last chip.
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
  maxSuggestions = 6,
  groups,
}: {
  id: string;
  label: string;
  items: string[];
  options: string[];
  onChange: (items: string[]) => void;
  placeholder?: string;
  tone?: "primary" | "alert" | "neutral";
  maxSuggestions?: number;
  /** Option → the group it belongs to */
  groups?: Record<string, string>;
}) {
  const [text, setText] = useState("");
  const [group, setGroup] = useState<string | null>(null);
  // The chip being edited, and its text while editing
  const [editing, setEditing] = useState<{ index: number; text: string } | null>(null);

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
    if (!value || has(value)) return;
    onChange([...items, value]);
  };

  const query = text.trim().toLowerCase();
  // Typing searches everything; otherwise the open group in full, or the first few of the list
  const inGroup = browsing && group && !query;
  const suggestions = options
    .filter((o) => !has(o) && (query ? o.toLowerCase().includes(query) : !inGroup || groups?.[o] === group))
    .slice(0, inGroup ? 60 : query && browsing ? 12 : maxSuggestions);

  const chipTone = {
    primary: "bg-primary-50 text-primary-800 dark:bg-primary-500/15 dark:text-primary-200",
    alert: "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300",
    neutral: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
  }[tone];

  return (
    <div>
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
          <span key={`${item}-${i}`} className={clsx("inline-flex items-center gap-1 rounded-full py-0.5 pl-2.5 pr-1 text-[12px]", chipTone)}>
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
              className="inline-flex h-4 w-4 items-center justify-center rounded-full text-[13px] leading-none opacity-60 hover:bg-black/10 hover:opacity-100"
            >
              ×
            </button>
          </span>
          )
        )}
        <input
          id={id}
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              add(text);
            } else if (e.key === "Backspace" && !text && items.length > 0) {
              onChange(items.slice(0, -1));
            }
          }}
          onBlur={() => add(text)}
          placeholder={placeholder}
          className="min-w-[120px] flex-1 border-0 bg-transparent px-1 py-0.5 text-[12.5px] text-slate-800 outline-none placeholder:text-slate-400 focus:ring-0 dark:text-slate-100"
        />
      </div>
      {browsing && (
        <div className="mt-1.5 flex flex-wrap gap-1" role="group" aria-label={`${label} groups`}>
          {groupNames.map((g) => (
            <button
              key={g}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setGroup(group === g ? null : g);
                setText("");
              }}
              aria-pressed={group === g}
              className={clsx(
                "rounded border px-1.5 py-0.5 text-[11px] font-medium transition-colors",
                group === g && !query
                  ? "border-primary-600 bg-primary-600 text-white"
                  : "border-slate-200 text-slate-600 hover:border-primary-300 hover:text-primary-700 dark:border-slate-700 dark:text-slate-300"
              )}
            >
              {g}
            </button>
          ))}
        </div>
      )}
      {suggestions.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {suggestions.map((s) => (
            <button
              key={s}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => add(s)}
              className="rx-chip"
              title={groups?.[s]}
            >
              + {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
