"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

export function ThemeToggle() {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem("theme");
    if (saved === "dark" || (!saved && window.matchMedia("(prefers-color-scheme: dark)").matches)) {
      setDark(true);
      document.documentElement.classList.add("dark");
    }
  }, []);

  const toggle = () => {
    const next = !dark;
    setDark(next);
    if (next) {
      document.documentElement.classList.add("dark");
      localStorage.setItem("theme", "dark");
    } else {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("theme", "light");
    }
  };

  return (
    <button
      onClick={toggle}
      className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E1EBEB] bg-white transition-colors duration-150 hover:bg-primary-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800"
      title={dark ? "Light mode" : "Dark mode"}
    >
      {dark ? (
        <Sun size={15} className="text-slate-400" />
      ) : (
        <Moon size={15} className="text-slate-400" />
      )}
    </button>
  );
}
