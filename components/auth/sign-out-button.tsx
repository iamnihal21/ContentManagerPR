"use client";

import { useState } from "react";
import { LoaderCircle, LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

export function SignOutButton({ className = "text-faint hover:bg-raised hover:text-muted" }: { className?: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  async function signOut() {
    setPending(true);
    const { error } = await createSupabaseBrowserClient().auth.signOut();
    if (error) {
      setPending(false);
      return toast.error("Could not sign out. Check your connection and try again.");
    }
    toast.success("Signed out.");
    router.replace("/login");
    router.refresh();
  }
  return (
    <button className={`grid size-9 shrink-0 place-items-center rounded-lg disabled:opacity-50 ${className}`} aria-label="Sign out" title="Sign out" disabled={pending} onClick={() => void signOut()}>
      {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <LogOut className="size-4" aria-hidden />}
    </button>
  );
}
