"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";

type Ann = { id: number; title: string; body: string | null; level: string };

/** Announcements from the platform, at the top of a clinic's screens. Each can be closed. */
export function AnnouncementBanner({ items }: { items: Ann[] }) {
  const [hidden, setHidden] = useState<number[]>([]);
  useEffect(() => {
    try {
      setHidden(JSON.parse(localStorage.getItem("dm:closed-announcements") ?? "[]"));
    } catch {
      setHidden([]);
    }
  }, []);
  const close = (id: number) => {
    const next = [...hidden, id];
    setHidden(next);
    try {
      localStorage.setItem("dm:closed-announcements", JSON.stringify(next.slice(-50)));
    } catch {
      // private mode: closed for this visit only
    }
  };
  const shown = items.filter((a) => !hidden.includes(a.id));
  if (!shown.length) return null;
  return (
    <div className="no-print mb-4 space-y-2">
      {shown.map((a) => (
        <div
          key={a.id}
          role="status"
          className={`flex items-start gap-3 rounded-md border px-4 py-2.5 text-[13px] ${
            a.level === "warning"
              ? "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
              : "border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-200"
          }`}
        >
          <div className="flex-1">
            <strong>{a.title}</strong>
            {a.body && <span className="block whitespace-pre-line">{a.body}</span>}
          </div>
          <button type="button" onClick={() => close(a.id)} aria-label="Close" className="opacity-60 hover:opacity-100"><X size={14} /></button>
        </div>
      ))}
    </div>
  );
}
