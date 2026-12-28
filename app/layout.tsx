import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Toaster } from "sonner";
import { AppShell } from "@/components/layout/app-shell";
import { APP_NAME } from "@/lib/brand";
import { samplePublishing } from "@/lib/demo/mode";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: APP_NAME,
    template: `%s · ${APP_NAME}`,
  },
  description: "Plan, publish, and understand every social channel from one workspace.",
};


export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  let account: string | null = samplePublishing() ? "Demo account" : null;
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase.auth.getClaims();
    account = typeof data?.claims.email === "string" ? data.claims.email : null;
  }
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem('propcast-theme');document.documentElement.dataset.theme=t==='dark'||t==='light'?t:matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}catch{document.documentElement.dataset.theme='light'}` }} /></head>
      <body>
        <AppShell account={account} demo={samplePublishing()}>{children}</AppShell>
        <Toaster position="top-right" closeButton duration={5000} toastOptions={{ classNames: { success: "[&_[data-icon]]:text-ai", error: "[&_[data-icon]]:text-rose-600" } }} />
      </body>
    </html>
  );
}
