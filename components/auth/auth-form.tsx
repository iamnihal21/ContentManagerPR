"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { MailCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { inputClass, PasswordField } from "@/components/auth/password-field";
import { authErrorMessage, validateCredentials } from "@/lib/auth-validation";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type Mode = "login" | "signup" | "forgot";
const titles: Record<Mode, string> = { login: "Sign in", signup: "Create account", forgot: "Send reset link" };

export function AuthForm({ next }: { next: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("login");
  const [pending, setPending] = useState(false);
  const [invalid, setInvalid] = useState<string[]>([]);
  // Email waiting for confirmation, so the person can resend the link.
  const [sentTo, setSentTo] = useState("");
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (!cooldown) return;
    const timer = setTimeout(() => setCooldown(cooldown - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const callback = () => `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;

  async function resend(email: string) {
    if (cooldown) return;
    setPending(true);
    const { error } = await createSupabaseBrowserClient().auth.resend({ type: "signup", email, options: { emailRedirectTo: callback() } });
    setPending(false);
    if (error) return toast.error(authErrorMessage(error.message));
    setSentTo(email);
    setCooldown(60);
    toast.success(`Confirmation email sent to ${email}. Check your inbox and spam folder.`);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const problem = validateCredentials(mode, email, password, String(form.get("confirm") ?? ""));
    setInvalid(problem?.fields ?? []);
    if (problem) return toast.error(problem.message);

    setPending(true);
    const supabase = createSupabaseBrowserClient();
    try {
      if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
        });
        if (error) throw error;
        // Same message whether or not the account exists, so the form cannot be used to probe emails.
        toast.success("If an account exists for this email, a reset link is on its way.");
        setMode("login");
      } else if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error?.message === "Email not confirmed") {
          toast.error("Confirm your email before signing in.", { action: { label: "Resend email", onClick: () => void resend(email) } });
          return;
        }
        if (error) throw error;
        toast.success("Signed in.");
        router.replace(next);
        router.refresh();
      } else {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: callback() } });
        if (error) throw error;
        // Supabase answers an existing email with a user that has no identities and sends nothing.
        if (data.user && data.user.identities?.length === 0) {
          toast.error("An account with this email already exists. Sign in instead.");
          setMode("login");
          return;
        }
        if (data.session) {
          toast.success("Account created.");
          router.replace(next);
          router.refresh();
          return;
        }
        setSentTo(email);
        setCooldown(60);
        toast.success(`Account created. We sent a confirmation link to ${email}.`);
      }
    } catch (error) {
      toast.error(authErrorMessage(error instanceof Error ? error.message : ""));
    } finally {
      setPending(false);
    }
  }

  if (sentTo) return (
    <div className="space-y-4 rounded-xl bg-panel p-5 text-sm">
      <MailCheck className="size-6 text-brand-300" aria-hidden />
      <p className="text-ink">We sent a confirmation link to <strong className="break-all">{sentTo}</strong>. Open it to activate your account.</p>
      <p className="text-muted">Nothing arrived? Check spam, or resend the link.</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" loading={pending} disabled={cooldown > 0} onClick={() => void resend(sentTo)}>{cooldown ? `Resend in ${cooldown}s` : "Resend email"}</Button>
        <Button variant="ghost" size="sm" onClick={() => { setSentTo(""); setMode("login"); }}>Back to sign in</Button>
      </div>
    </div>
  );

  return (
    <div className="w-full">
      {mode !== "forgot" && <div className="mb-6 flex rounded-xl bg-panel p-1" role="tablist" aria-label="Authentication mode">
        {(["login", "signup"] as const).map((item) => <button key={item} type="button" role="tab" aria-selected={mode === item} onClick={() => { setMode(item); setInvalid([]); }} className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition ${mode === item ? "bg-canvas text-ink shadow-sm" : "text-muted"}`}>{titles[item]}</button>)}
      </div>}
      {mode === "forgot" && <p className="mb-5 text-sm text-muted">Enter your account email and we will send you a link to set a new password.</p>}
      <form key={mode} onSubmit={submit} noValidate className="space-y-4">
        <label className="block text-xs font-semibold text-secondary">Email
          <input name="email" type="email" autoComplete="email" aria-invalid={invalid.includes("email") || undefined} className={inputClass} placeholder="you@company.com" />
        </label>
        {mode !== "forgot" && <PasswordField label="Password" name="password" autoComplete={mode === "login" ? "current-password" : "new-password"} invalid={invalid.includes("password")} />}
        {mode === "signup" && <PasswordField label="Confirm password" name="confirm" autoComplete="new-password" invalid={invalid.includes("confirm")} />}
        {mode === "signup" && <p className="text-xs text-muted">At least 8 characters, with a letter and a number.</p>}
        {mode === "login" && <button type="button" onClick={() => { setMode("forgot"); setInvalid([]); }} className="text-xs font-medium text-muted hover:text-ink">Forgot password?</button>}
        <Button type="submit" className="h-11 w-full rounded-full" loading={pending}>{titles[mode]}</Button>
        {mode === "forgot" && <button type="button" onClick={() => setMode("login")} className="w-full text-center text-xs font-medium text-muted hover:text-ink">Back to sign in</button>}
      </form>
    </div>
  );
}
