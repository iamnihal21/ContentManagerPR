"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Sidebar } from "@/components/layout/sidebar";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { legalPaths } from "@/lib/legal";

export function AppShell({ children, account, demo, inbox }: { children: ReactNode; account: string | null; demo: boolean; inbox: number }) {
  const pathname = usePathname();

  if (legalPaths.includes(pathname)) return <>{children}</>;
  if (pathname === "/login" || pathname === "/reset-password" || pathname === "/unlock") return <><div className="fixed right-4 top-4 z-50 rounded-lg border border-line bg-canvas"><ThemeToggle /></div>{children}</>;

  return (
    <div className="min-h-screen bg-page">
      <Sidebar account={account} demo={demo} inbox={inbox} />
      <div className="lg:pl-[236px]">
        <main className="w-full max-w-[1320px] px-[max(3vw,16px)] pb-16 pt-7">
          {demo && <p role="note" className="mb-5 inline-flex rounded-full bg-raised px-3 py-1 text-[13px] text-muted lg:hidden">Sample data for the demo. Nothing is posted.</p>}
          {children}
        </main>
      </div>
    </div>
  );
}
