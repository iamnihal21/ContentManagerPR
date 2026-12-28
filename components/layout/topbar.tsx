"use client";

import { Menu } from "lucide-react";
import { ThemeToggle } from "@/components/layout/theme-toggle";

export function Topbar({ onOpenNavigation }: { onOpenNavigation: () => void }) {
  return (
    <header className="flex h-16 items-center gap-3 border-b border-line bg-canvas px-4 sm:px-6 lg:px-8">
      <button className="grid size-10 place-items-center rounded-lg text-muted hover:bg-raised lg:hidden" onClick={onOpenNavigation} aria-label="Open navigation"><Menu className="size-5" /></button>
      <div className="ml-auto flex items-center gap-2"><ThemeToggle /></div>
    </header>
  );
}
