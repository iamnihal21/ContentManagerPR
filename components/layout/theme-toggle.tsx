"use client";

import { Moon, Sun } from "lucide-react";

export function ThemeToggle() {
  function toggle() {
    const theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem("propcast-theme", theme); } catch { /* The toggle still works when storage is unavailable. */ }
  }

  return <button type="button" onClick={toggle} className="grid size-10 shrink-0 place-items-center rounded-lg text-secondary hover:bg-raised" aria-label="Toggle light and dark theme" title="Toggle light and dark theme">
    <Moon className="theme-moon size-5" aria-hidden />
    <Sun className="theme-sun size-5" aria-hidden />
  </button>;
}
