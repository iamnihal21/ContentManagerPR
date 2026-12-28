import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth/auth-form";
import { APP_NAME } from "@/lib/brand";
import { Logo } from "@/components/ui/logo";
import { FlashToast } from "@/components/ui/flash-toast";
import { isSupabaseConfigured } from "@/lib/env";
import { safeReturnPath } from "@/lib/security-policy";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Sign in" };

const errors: Record<string, string> = {
  // With PKCE, a link opened in another browser still confirms the email but cannot start the session here.
  confirmation_failed: "We could not finish signing you in from that link. If you just confirmed your email, sign in below. Otherwise request a new link.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const query = await searchParams;
  const host = (await headers()).get("host") ?? "localhost";
  const next = safeReturnPath(query.next ?? null, `http://${host}`);
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (user) redirect(next);
  }

  return (
    <div className="min-h-screen bg-page px-4">
      <FlashToast type="error" message={query.error ? errors[query.error] ?? "Something went wrong. Please try again." : undefined} />
      <header className="mx-auto flex h-16 max-w-5xl items-center">
        <Logo />
      </header>
      <main className="mx-auto w-full max-w-sm pb-16 pt-16 sm:pt-24">
        <h1 className="text-[32px] font-extrabold leading-tight tracking-tight text-ink">Sign in to {APP_NAME}</h1>
        <p className="mt-1 text-sm text-muted">Approve videos from Claude once and post them to every account.</p>
        {!isSupabaseConfigured() && <p className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">Supabase is not configured. Add the Supabase keys to .env.local to enable sign in.</p>}
        <div className="mt-8"><AuthForm next={next} /></div>
      </main>
    </div>
  );
}
