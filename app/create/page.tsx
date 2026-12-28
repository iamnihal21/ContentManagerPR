import type { Metadata } from "next";
import Link from "next/link";
import { DatabaseZap, LockKeyhole } from "lucide-react";
import { PostStudio } from "@/components/posts/post-studio";
import { samplePublishing } from "@/lib/demo/mode";
import { demoComposer } from "@/lib/demo/portal";
import { isSupabaseConfigured } from "@/lib/env";
import { getComposerProjects, type ComposerProject } from "@/lib/posts";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Create post" };
export const dynamic = "force-dynamic";

export default async function CreatePostPage() {
  let authenticated = samplePublishing();
  let setupError = "";
  let projects: ComposerProject[] = samplePublishing() ? demoComposer : [];
  if (isSupabaseConfigured()) {
    try {
      const supabase = await createSupabaseServerClient();
      const { data: { user } } = await supabase.auth.getUser();
      authenticated = Boolean(user);
      if (user) projects = await getComposerProjects(user);
    } catch (error) {
      setupError = error instanceof Error ? error.message : "Post database setup is incomplete.";
    }
  }

  return <div className="space-y-6"><header><h1 className="text-2xl font-semibold tracking-tight text-ink">Create post</h1><p className="mt-1 max-w-2xl text-sm text-muted">Select project accounts, attach media, and publish now or schedule for later.</p></header>{!authenticated && <div className="flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800"><LockKeyhole className="mt-0.5 size-4 shrink-0" /><p className="flex-1">Sign in before creating a post.</p><Link href="/login" className="rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white">Sign in</Link></div>}{setupError && <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"><DatabaseZap className="mt-0.5 size-4 shrink-0" /><p>Apply the latest posts migration before using the composer. {setupError}</p></div>}{authenticated && !setupError && <PostStudio projects={projects} schedulerReady={Boolean(process.env.CRON_SECRET)} />}</div>;
}
