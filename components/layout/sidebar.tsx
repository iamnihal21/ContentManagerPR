"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { LogoMark } from "@/components/ui/logo";
import { APP_NAME } from "@/lib/brand";
import { moreNavigation, navigation, type NavigationItem } from "@/lib/navigation";

type SidebarProps = { account: string | null; demo: boolean; inbox: number };

const isActive = (pathname: string, href: string) => href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

/** Dark menu on the left on wide screens; a scrolling bar across the top on phones and tablets. */
export function Sidebar({ account, demo, inbox }: SidebarProps) {
  const pathname = usePathname();
  const item = ({ label, href, icon: Icon, badge }: NavigationItem, small = false) => {
    const active = isActive(pathname, href);
    const count = badge === "inbox" ? inbox : 0;
    return <Link key={href} href={href} aria-current={active ? "page" : undefined}
      className={`flex shrink-0 items-center gap-3 rounded-[10px] whitespace-nowrap transition-colors ${small ? "min-h-10 px-3 text-sm" : "min-h-11 px-3 font-medium"} ${active ? "bg-em font-bold text-em-ink" : "text-[#b9cec4] hover:bg-[#13261d] hover:text-white"}`}>
      <Icon className={small ? "size-4 shrink-0" : "size-5 shrink-0"} strokeWidth={1.8} aria-hidden />
      <span className="lg:flex-1">{label}</span>
      {count > 0 && <span className={`rounded-full px-2.5 text-[13px] font-bold ${active ? "bg-em-ink text-white" : "bg-pk text-pk-ink"}`} aria-label={`${count} waiting`}>{count}</span>}
    </Link>;
  };

  return (
    <aside className="sticky top-0 z-40 flex items-center gap-2.5 overflow-x-auto bg-side px-3 py-2.5 text-[#e8f4ee] lg:fixed lg:inset-y-0 lg:left-0 lg:w-[236px] lg:flex-col lg:items-stretch lg:gap-6 lg:overflow-x-visible lg:overflow-y-auto lg:px-3.5 lg:py-5">
      <Link href="/" className="flex shrink-0 items-center gap-2.5 px-1 text-xl font-extrabold lg:px-2" aria-label={`${APP_NAME} home`}>
        <LogoMark size={30} /><span className="hidden lg:inline">{APP_NAME}</span>
      </Link>
      <nav className="flex gap-0.5 lg:flex-col" aria-label="Main navigation">{navigation.map((entry) => item(entry))}</nav>
      <nav className="flex gap-0.5 lg:-mt-3 lg:flex-col lg:border-t lg:border-[#1d3529] lg:pt-3" aria-label="More">{moreNavigation.map((entry) => item(entry, true))}</nav>
      <div className="ml-auto flex shrink-0 items-center gap-1 lg:hidden">
        <ThemeToggle className="text-[#b9cec4] hover:bg-[#13261d] hover:text-white" />
        {account && !demo && <SignOutButton className="text-[#b9cec4] hover:bg-[#13261d] hover:text-white" />}
      </div>
      <div className="mt-auto hidden gap-3 px-2 text-[13px] text-[#8fa79b] lg:grid">
        {demo && <p>All videos, numbers and accounts here are sample data for the demo. Nothing is posted.</p>}
        <div className="flex items-center gap-2.5 text-sm text-[#e8f4ee]">
          {account ? <>
            <span className="grid size-[34px] shrink-0 place-items-center rounded-full bg-em font-bold text-em-ink" aria-hidden>{account[0]?.toUpperCase()}</span>
            <span className="min-w-0 flex-1 truncate" title={account}>{account}</span>
          </> : <Link href="/login" className="flex-1 font-semibold text-em hover:underline">Sign in</Link>}
          {account && !demo && <SignOutButton className="text-[#8fa79b] hover:bg-[#13261d] hover:text-white" />}
          <ThemeToggle className="text-[#8fa79b] hover:bg-[#13261d] hover:text-white" />
        </div>
      </div>
    </aside>
  );
}
