import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import Link from "next/link";
import { DatabaseZap, LockKeyhole } from "lucide-react";
import { ProjectManager, type ProjectView, type SocialAccountOption } from "@/components/projects/project-manager";
import { samplePublishing } from "@/lib/demo/mode";
import { demoAccounts, demoProjects } from "@/lib/demo/portal";
import { isSupabaseConfigured } from "@/lib/env";
import { listProjectsForUser } from "@/lib/projects";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Projects" };
export const dynamic = "force-dynamic";

export default async function ProjectsPage() {
  let authenticated = samplePublishing();
  let setupError = "";
  let projects: ProjectView[] = samplePublishing() ? demoProjects : [];
  let accounts: SocialAccountOption[] = samplePublishing() ? demoAccounts : [];
  if (isSupabaseConfigured()) {
    try {
      const supabase = await createSupabaseServerClient();
      const { data: { user } } = await supabase.auth.getUser();
      authenticated = Boolean(user);
      if (user) {
        const result = await listProjectsForUser(user);
        projects = result.projects as ProjectView[];
        accounts = result.accounts as SocialAccountOption[];
      }
    } catch (error) {
      setupError = error instanceof Error ? error.message : "Projects database setup is incomplete.";
    }
  }

  return <div className="space-y-6"><PageHeader title="Projects" description="Keep each brand separate, like PropShort and PropCompare, with its own accounts, posts and numbers." />{!authenticated && <div className="flex items-start gap-3 rounded-2xl border border-line bg-raised px-4 py-3 text-sm text-ink"><LockKeyhole className="mt-0.5 size-4 shrink-0" /><p className="flex-1">Sign in before managing workspace projects.</p><Link href="/login" className="rounded-lg bg-ink px-3 py-1.5 text-xs font-semibold text-page">Sign in</Link></div>}{setupError && <div className="flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"><DatabaseZap className="mt-0.5 size-4 shrink-0" /><p>Apply the latest Supabase projects migration before using this page. {setupError}</p></div>}<ProjectManager projects={projects} accounts={accounts} enabled={authenticated && !setupError} /></div>;
}
