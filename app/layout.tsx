import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Schibsted_Grotesk } from "next/font/google";
import { Toaster } from "sonner";
import { AppShell } from "@/components/layout/app-shell";
import { APP_NAME } from "@/lib/brand";
import { inboxCount } from "@/lib/inbox-data";
import { samplePublishing } from "@/lib/demo/mode";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import "./globals.css";

const font = Schibsted_Grotesk({ subsets: ["latin"], variable: "--font-schibsted", display: "swap" });

export const metadata: Metadata = {
  title: {
    default: APP_NAME,
    template: `%s · ${APP_NAME}`,
  },
  description: "Videos from your Claude project arrive here, get approved once and go out to every account.",
};

export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  let account: string | null = samplePublishing() ? "PropShort team" : null;
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase.auth.getClaims();
    account = typeof data?.claims.email === "string" ? data.claims.email : null;
  }
  return (
    <html lang="en" className={font.variable} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem('propcast-theme');document.documentElement.dataset.theme=t==='dark'||t==='light'?t:matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}catch{document.documentElement.dataset.theme='light'}` }} /></head>
      <body>
        <AppShell account={account} demo={samplePublishing()} inbox={await inboxCount()}>{children}</AppShell>
        <Toaster position="bottom-center" closeButton duration={5000} toastOptions={{ classNames: { success: "[&_[data-icon]]:text-ai", error: "[&_[data-icon]]:text-rose-600" } }} />
      </body>
    </html>
  );
}
