"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { APP_NAME } from "@/lib/brand";
import { LogoMark } from "@/components/ui/logo";
import { navigation } from "@/lib/navigation";

type SidebarProps = { open: boolean; onClose: () => void; account: string | null; demo: boolean };

// Always visible on desktop, a drawer on small screens.
export function Sidebar({ open, onClose, account, demo }: SidebarProps) {
  const pathname = usePathname();
  return (
    <>
      {open && <button className="fixed inset-0 z-40 bg-ink/30 lg:hidden" onClick={onClose} aria-label="Close navigation" />}
      <aside className={`fixed inset-y-0 left-0 z-50 flex w-60 flex-col border-r border-line bg-canvas transition-transform lg:visible lg:translate-x-0 ${open ? "translate-x-0" : "invisible -translate-x-full"}`}>
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-line px-5">
          <Link href="/posts" className="flex items-center gap-2.5 text-lg font-semibold tracking-tight text-ink" onClick={onClose}><LogoMark size={28} />{APP_NAME}</Link>
          <button className="grid size-9 place-items-center rounded-lg text-muted hover:bg-raised lg:hidden" onClick={onClose} aria-label="Close menu"><X className="size-5" /></button>
        </div>
        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4" aria-label="Main navigation">
          {navigation.map((group) => <div key={group.title}>
            <p className="px-3 pb-1 text-xs font-medium text-faint">{group.title}</p>
            <ul className="space-y-0.5">{group.items.map(({ label, href, icon: Icon }) => {
              const active = pathname === href;
              return <li key={href}><Link href={href} onClick={onClose} aria-current={active ? "page" : undefined} className={`flex min-h-9 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${active ? "bg-brand-50 text-brand-300" : "text-secondary hover:bg-raised"}`}>
                <Icon className={`size-4 shrink-0 ${active ? "text-brand-300" : "text-faint"}`} aria-hidden /><span className="flex-1">{label}</span>
              </Link></li>;
            })}</ul>
          </div>)}
        </nav>
        {account ? <div className="flex items-center gap-2 border-t border-line p-3">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-600 text-sm font-semibold text-white" aria-hidden>{account[0]?.toUpperCase()}</span>
          <span className="min-w-0 flex-1 truncate text-sm" title={account}>{account}</span>{!demo && <SignOutButton />}
        </div> : <div className="border-t border-line p-3"><Link href="/login" onClick={onClose} className="block rounded-lg px-3 py-2 text-sm font-medium text-brand-300 hover:bg-raised">Sign in</Link></div>}
      </aside>
    </>
  );
}
