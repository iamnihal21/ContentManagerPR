"use client";

import { useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";
import { ThemeToggle } from "@/components/layout/theme-toggle";

export function AppShell({ children, account, demo }: { children: ReactNode; account: string | null; demo: boolean }) {
  const pathname = usePathname();
  const [navigationOpen, setNavigationOpen] = useState(false);

  if (pathname === "/login" || pathname === "/reset-password" || pathname === "/unlock") return <><div className="fixed right-4 top-4 z-50 rounded-lg border border-line bg-canvas"><ThemeToggle /></div>{children}</>;

  return (
    <div className="min-h-screen bg-page">
      <Sidebar open={navigationOpen} onClose={() => setNavigationOpen(false)} account={account} demo={demo} />
      <div className="lg:pl-60">
        <div className="sticky top-0 z-30">
          <Topbar onOpenNavigation={() => setNavigationOpen(true)} />
        </div>
        <main className="mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          {demo && <p role="note" className="mb-6 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-800">Demo with sample data. Nothing is posted.</p>}
          {children}</main>
      </div>
    </div>
  );
}
