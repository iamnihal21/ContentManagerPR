import type { PostMetrics } from "@/lib/analytics-providers";
import { samplePublishing } from "@/lib/demo/mode";
import { demoAccounts, demoRows } from "@/lib/demo/portal";
import { rankAccounts, type AccountPerformance } from "@/lib/account-ranking";
import { engagementOf, hasEngagement, viewsOf } from "@/lib/insights";
import { getActivityWorkspace } from "@/lib/publishing-activity";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const rankingDays = 30;
const daysAgo = (days: number) => new Date(Date.now() - days * 86400_000).toISOString();

// post_targets.metrics is filled by the views snapshot job (collectMetricSnapshots in lib/post-analytics).
export async function getAccountPerformance() {
  if (samplePublishing()) return rankAccounts(demoAccounts.map((account) => {
    const rows = demoRows().filter((row) => row.accountId === account.id), engagement = rows.reduce((sum, row) => sum + engagementOf(row.metrics), 0);
    return { accountId: account.id, platform: account.platform, name: account.display_name, username: account.username, posts: rows.length, measuredPosts: rows.length, views: rows.reduce((sum, row) => sum + row.metrics.views, 0), engagement, engagementPerPost: engagement / rows.length };
  }));
  const workspace = await getActivityWorkspace();
  if (workspace === null) return null;
  if (!workspace) return [];
  const admin = createSupabaseAdminClient();
  const [{ data: targets, error }, { data: accounts, error: accountError }] = await Promise.all([
    admin.from("post_targets").select("social_account_id,metrics,posts!inner(workspace_id)")
      .eq("posts.workspace_id", workspace).eq("status", "published").gte("published_at", daysAgo(rankingDays))
      .order("published_at", { ascending: false }).limit(5000),
    admin.from("social_accounts").select("id,platform,display_name,username").eq("workspace_id", workspace),
  ]);
  if (error?.code === "42703") return "missing-metrics" as const;
  if (error) throw error;
  if (accountError) throw accountError;

  const rows = new Map<string, AccountPerformance>();
  const engagementPosts = new Map<string, number>();
  for (const target of targets) {
    const account = accounts.find(({ id }) => id === target.social_account_id);
    if (!account) continue;
    const row = rows.get(account.id) ?? { accountId: account.id, platform: account.platform, name: account.display_name,
      username: account.username, posts: 0, measuredPosts: 0, views: 0, engagement: 0 };
    row.posts++;
    const metrics = target.metrics as PostMetrics | null;
    if (metrics) {
      row.measuredPosts++;
      row.views += viewsOf(metrics) ?? 0;
      if (hasEngagement(metrics)) {
        engagementPosts.set(account.id, (engagementPosts.get(account.id) ?? 0) + 1);
        row.engagement += engagementOf(metrics);
      }
    }
    rows.set(account.id, row);
  }
  for (const row of rows.values()) {
    const measured = engagementPosts.get(row.accountId);
    if (measured) row.engagementPerPost = row.engagement / measured;
  }
  return rankAccounts([...rows.values()]);
}
