"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Logo } from "@/components/ui/logo";
import { toast } from "sonner";
import { PasswordField } from "@/components/auth/password-field";
import { Button } from "@/components/ui/button";
import { authErrorMessage, validateNewPassword } from "@/lib/auth-validation";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

// Reached from the reset email: /auth/callback signs the person in, then sends them here.
export default function ResetPasswordPage() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [invalid, setInvalid] = useState<string[]>([]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    const problem = validateNewPassword(password, String(form.get("confirm") ?? ""));
    setInvalid(problem?.fields ?? []);
    if (problem) return toast.error(problem.message);
    setPending(true);
    const { error } = await createSupabaseBrowserClient().auth.updateUser({ password });
    setPending(false);
    if (error) return toast.error(authErrorMessage(error.message));
    toast.success("Password updated. You are signed in.");
    router.replace("/");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-canvas px-4">
      <header className="mx-auto flex h-16 max-w-5xl items-center">
        <Logo />
      </header>
      <main className="mx-auto w-full max-w-sm pb-16 pt-16 sm:pt-24">
        <h1 className="text-[32px] font-extrabold leading-tight tracking-tight text-ink">Set a new password</h1>
        <p className="mt-1 text-sm text-muted">At least 8 characters, with a letter and a number.</p>
        <form onSubmit={submit} noValidate className="mt-8 space-y-4">
          <PasswordField label="New password" name="password" autoComplete="new-password" invalid={invalid.includes("password")} />
          <PasswordField label="Confirm new password" name="confirm" autoComplete="new-password" invalid={invalid.includes("confirm")} />
          <Button type="submit" className="h-11 w-full rounded-full" loading={pending}>Update password</Button>
        </form>
      </main>
    </div>
  );
}
