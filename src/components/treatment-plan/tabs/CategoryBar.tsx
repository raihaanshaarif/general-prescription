"use client";
import { useState, useRef, useEffect } from "react";
import { ChevronDown } from "lucide-react";
import clsx from "clsx";
import { DIAGNOSIS_CATEGORIES, STATIC_DIAGNOSIS_OPTIONS } from "@/lib/teeth";

interface Props {
  onSelectCondition: (cat: string, condition: string) => void;
  diagnosisOptions?: string[];
}

const CATS_WITH_DROPDOWN = Object.keys(DIAGNOSIS_CATEGORIES).filter(
  (k) => !["Missing", "Filed", "Caries"].includes(k)
);
const CATS_SINGLE = ["Missing", "Filed", "Caries"];

export default function CategoryBar({ onSelectCondition, diagnosisOptions }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  const barRef = useRef<HTMLDivElement>(null);

  const availableOptions = (diagnosisOptions && diagnosisOptions.length > 0
    ? diagnosisOptions
    : STATIC_DIAGNOSIS_OPTIONS
  ).filter((option) => option?.trim());

  const visibleCategories = Object.fromEntries(
    Object.entries(DIAGNOSIS_CATEGORIES).map(([category, options]) => [
      category,
      options.filter((option) => availableOptions.includes(option)),
    ])
  ) as Record<string, string[]>;

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (barRef.current && !barRef.current.contains(e.target as Node)) setOpen(null);
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  return (
    <div ref={barRef} className="relative flex flex-wrap gap-[6px]">
      {CATS_WITH_DROPDOWN.map(cat => (
        <button
          key={cat}
          onClick={() => setOpen(open === cat ? null : cat)}
          className={clsx(
            "inline-flex items-center gap-[5px] border rounded-full px-3 py-[5px] text-[12px] cursor-pointer transition-colors whitespace-nowrap",
            open === cat
              ? "bg-primary-600 text-white border-primary-600"
              : "bg-white text-slate-600 border-slate-300 hover:bg-primary-50 hover:border-primary-600 hover:text-primary-600"
          )}
        >
          {cat} <ChevronDown size={10} />
        </button>
      ))}
      {CATS_SINGLE.map(cat => (
        <button
          key={cat}
          onClick={() => onSelectCondition(cat, cat)}
          className="inline-flex items-center gap-[5px] bg-white border border-slate-300 rounded-full px-3 py-[5px] text-[12px] text-slate-600 cursor-pointer transition-colors whitespace-nowrap hover:bg-primary-50 hover:border-primary-600 hover:text-primary-600"
        >
          {cat}
        </button>
      ))}

      {/* Dropdown */}
      {open && (
        <div className="absolute top-full left-0 mt-1 rounded-lg border border-slate-200 bg-white shadow-card shadow-[0_4px_16px_rgba(0,0,0,0.1)] p-2 z-[100] flex flex-wrap gap-[6px] max-w-[500px]">
          {visibleCategories[open]?.length
            ? visibleCategories[open].map((opt) => (
            <button
              key={opt}
              onClick={() => { onSelectCondition(open, opt); setOpen(null); }}
              className="bg-slate-50 border border-slate-200 rounded px-[10px] py-[5px] text-[12px] text-slate-600 cursor-pointer hover:bg-primary-50 hover:border-primary-600 hover:text-primary-600 transition-colors"
            >
              {opt}
            </button>
          ))
            : <span className="text-[12px] text-slate-500">No diagnosis options available.</span>}
        </div>
      )}
    </div>
  );
}
