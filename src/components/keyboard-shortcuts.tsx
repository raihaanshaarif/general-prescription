"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export function KeyboardShortcuts() {
  const router = useRouter();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Only trigger with Ctrl/Cmd
      if (!(e.ctrlKey || e.metaKey)) return;

      // Don't trigger when typing in inputs
      const target = e.target as HTMLElement;
      if (
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable
      ) {
        return;
      }

      switch (e.key.toLowerCase()) {
        case "n":
          e.preventDefault();
          router.push("/dashboard/patients/add");
          break;
        case "a":
          e.preventDefault();
          router.push("/dashboard/appointments/add");
          break;
        case "p":
          e.preventDefault();
          window.print();
          break;
        case "k":
          e.preventDefault();
          // Focus search (future: open command palette)
          const searchBtn = document.querySelector("[data-search-trigger]") as HTMLElement;
          if (searchBtn) searchBtn.click();
          break;
        case "d":
          e.preventDefault();
          router.push("/dashboard");
          break;
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [router]);

  return null;
}
