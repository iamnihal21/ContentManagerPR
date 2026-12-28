"use server";

import { revalidatePath } from "next/cache";
import { getErrorMessage } from "@/lib/errors";
import { collectMetricSnapshots } from "@/lib/post-analytics";
import { getActivityWorkspace } from "@/lib/publishing-activity";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const cooldownMs = 10 * 60_000;

/** Pulls fresh views for this workspace's recent posts. Limited to once per 10 minutes to protect provider rate limits. */
export async function refreshViews(): Promise<{ error?: string; saved?: number; posts?: number }> {
  try {
    const workspace = await getActivityWorkspace();
    if (!workspace) return { error: "Sign in to refresh views." };
    const { data: last, error } = await createSupabaseAdminClient().from("post_metric_snapshots").select("captured_at")
      .eq("workspace_id", workspace).order("captured_at", { ascending: false }).limit(1).maybeSingle();
    if (error) return { error: "Views history is not set up yet. Apply the post_metric_snapshots migration in Supabase." };
    const wait = last ? Date.parse(last.captured_at) + cooldownMs - Date.now() : 0;
    if (wait > 0) return { error: `Views were updated recently. Try again in ${Math.ceil(wait / 60_000)} min.` };
    const result = await collectMetricSnapshots(workspace);
    revalidatePath("/analytics");
    if (result.rateLimited.length && !result.saved) return { error: "The platforms are rate-limiting requests right now. Try again in an hour." };
    return { saved: result.saved, posts: result.posts };
  } catch (error) {
    console.error("Views refresh failed", getErrorMessage(error));
    return { error: "Could not refresh views. Try again in a few minutes." };
  }
}
