import type { ReactNode } from "react";
import Link from "next/link";
import { Logo } from "@/components/ui/logo";

export const legalUpdated = "1 January 2027";

/** Where people can write to the portal's owner. Set NEXT_PUBLIC_CONTACT_EMAIL to show an email address. */
export function Contact() {
  const email = process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim();
  return email ? <a className="font-semibold underline" href={`mailto:${email}`}>{email}</a> : <>a message to PropShort on Instagram or Facebook</>;
}

export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-page px-4">
      <header className="mx-auto flex h-16 max-w-3xl items-center justify-between">
        <Logo />
        <nav className="flex gap-4 text-sm text-muted"><Link href="/privacy" className="hover:text-ink">Privacy</Link><Link href="/data-deletion" className="hover:text-ink">Data deletion</Link></nav>
      </header>
      <main className="mx-auto w-full max-w-3xl pb-20 pt-8 text-[15px] leading-7 text-ink [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-bold [&_li]:ml-5 [&_li]:list-disc [&_ol>li]:list-decimal [&_p]:mt-3 [&_ul]:mt-2">
        <h1 className="text-[32px] font-extrabold leading-tight tracking-tight">{title}</h1>
        <p className="text-sm text-muted">Last updated {legalUpdated}</p>
        {children}
      </main>
    </div>
  );
}
