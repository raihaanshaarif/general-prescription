"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export function KeyboardShortcuts() {
  const router = useRouter();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger when typing in inputs
      const target = e.target as HTMLElement;
      if (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable) return;

      // Alt (Option) + N / A: Ctrl+N opens a new window in Chrome and Ctrl+A is select-all.
      // e.code, because Option+N on a Mac types a character instead of "n".
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const to = e.code === "KeyN" ? "/dashboard/patients/add" : e.code === "KeyA" ? "/dashboard/appointments/add" : null;
        if (to) {
          e.preventDefault();
          router.push(to);
        }
        return;
      }
      // Ctrl/Cmd + K: find a patient
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        (document.querySelector("[data-search-trigger]") as HTMLElement | null)?.click();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [router]);

  return null;
}

/** Key names for shortcut hints: the Mac's symbols on a Mac, Ctrl and Alt everywhere else. */
export function useShortcutKeys() {
  const [mac, setMac] = useState(false);
  useEffect(() => setMac(/Mac|iPhone|iPad/.test(navigator.platform)), []);
  return mac ? { mod: "⌘", alt: "⌥" } : { mod: "Ctrl+", alt: "Alt+" };
}
