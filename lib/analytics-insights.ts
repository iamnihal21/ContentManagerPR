import type { PostMetrics } from "@/lib/analytics-providers";
import { samplePublishing } from "@/lib/demo/mode";
import { demoAccounts, demoRows } from "@/lib/demo/portal";
import { buildInsights, periodStart, type InsightRange, type InsightRow } from "@/lib/insights";
import { getActivityWorkspace } from "@/lib/publishing-activity";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const analyticsPlatforms = ["facebook", "instagram", "youtube"] as const;
const rowLimit = 5000;

export function parsePlatform(value: string | undefined) {
  return analyticsPlatforms.find((platform) => platform === value);
}

/** Published destinations of one workspace since a date, newest first. */
export async function getInsightRows(workspace: string, since: string, platform?: string) {
  const query = createSupabaseAdminClient().from("post_targets")
    .select("id,platform,published_at,metrics,social_account_id,social_accounts(display_name),posts!inner(id,title,content,metadata,workspace_id)")
    .eq("posts.workspace_id", workspace).eq("status", "published").gte("published_at", since)
    .order("published_at", { ascending: false }).limit(rowLimit);
  if (platform) query.eq("platform", platform);
  const { data, error } = await query;
  if (error) return { error };
  const rows: InsightRow[] = data.map((target) => {
    const post = target.posts as unknown as { id: string; title: string | null; content: string; metadata: { mediaType?: string } | null };
    const account = target.social_accounts as unknown as { display_name: string } | null;
    return { targetId: target.id, postId: post.id, title: post.title, content: post.content, platform: target.platform,
      accountId: target.social_account_id ?? undefined, accountName: account?.display_name ?? "Social account", publishedAt: target.published_at as string,
      mediaType: post.metadata?.mediaType ?? undefined, metrics: target.metrics as PostMetrics | null };
  });
  return { rows, truncated: data.length === rowLimit };
}

export async function getAnalyticsInsights(range: InsightRange, platform?: string) {
  if (samplePublishing()) return { insights: buildInsights(demoRows().filter((row) => !platform || row.platform === platform), range, Date.now(), demoAccounts.filter((account) => !platform || account.platform === platform).map((account) => ({ id: account.id, name: account.display_name, platform: account.platform }))), platforms: [...analyticsPlatforms], truncated: false };
  const workspace = await getActivityWorkspace();
  if (workspace === null) return null;
  if (!workspace) return { insights: buildInsights([], range), platforms: [], truncated: false };
  const now = Date.now();
  // Load the previous period too, for the comparison.
  const since = new Date(periodStart(range, now) - range * 86400_000).toISOString();
  const [result, { data: accounts, error: accountError }] = await Promise.all([
    getInsightRows(workspace, since, platform),
    createSupabaseAdminClient().from("social_accounts").select("id,display_name,platform").eq("workspace_id", workspace),
  ]);
  if ("error" in result) {
    if (result.error?.code === "42703") return "missing-metrics" as const;
    throw result.error;
  }
  if (accountError) throw accountError;
  const platforms = analyticsPlatforms.filter((id) => accounts.some((account) => account.platform === id));
  const tableAccounts = accounts.filter((account) => !platform || account.platform === platform)
    .map((account) => ({ id: account.id, name: account.display_name ?? "Social account", platform: account.platform }));
  return { insights: buildInsights(result.rows, range, now, tableAccounts), platforms, truncated: result.truncated };
}
