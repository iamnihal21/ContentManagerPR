import { fetchPlatformPostMetrics, type PostMetrics } from "@/lib/analytics-providers";
import { samplePublishing } from "@/lib/demo/mode";
import { demoDaily, demoMetrics, demoPosts, demoViews } from "@/lib/demo/portal";
import { getErrorMessage } from "@/lib/errors";
import { ProviderError } from "@/lib/provider-errors";
import { markConnectionExpired } from "@/lib/social/connections";
import { getActivityWorkspace } from "@/lib/publishing-activity";
import { reportDate } from "@/lib/report-time";
import { decryptSecret } from "@/lib/social/crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getValidGoogleAccessToken } from "@/lib/youtube-uploads";
import { getValidInstagramToken } from "@/lib/instagram-tokens";
import { instagramLoginKind } from "@/lib/social/instagram";

const pageSize = 20;

export async function getPostAnalyticsList(page: number) {
  if (samplePublishing()) { const posts = demoPosts.filter((post) => post.published_at); return { posts, hasMore: false, views: new Map(posts.map((post) => [post.id, { views: demoViews(post.id), capturedAt: new Date().toISOString() }])) }; }
  const workspace = await getActivityWorkspace();
  if (workspace === null) return null;
  if (!workspace) return { posts: [], hasMore: false, views: new Map<string, { views: number; capturedAt: string }>() };
  const admin = createSupabaseAdminClient();
  const from = (page - 1) * pageSize;
  const { data, error } = await admin.from("posts")
    .select("id,title,content,published_at,post_targets(platform,status)")
    .eq("workspace_id", workspace).in("status", ["published", "partially_failed"])
    .order("published_at", { ascending: false, nullsFirst: false }).order("id")
    .range(from, from + pageSize);
  if (error) throw error;
  const posts = data.slice(0, pageSize);
  const views = new Map<string, { views: number; capturedAt: string }>();
  if (posts.length) {
    const { data: latest, error: viewsError } = await admin.rpc("latest_post_views", { p_workspace: workspace, p_posts: posts.map(({ id }) => id) });
    // Before the snapshot migration is applied the list still works, just without a views column.
    if (!viewsError) for (const row of latest as { post_id: string; views: number | null; captured_at: string }[]) {
      if (row.views !== null) views.set(row.post_id, { views: Number(row.views), capturedAt: row.captured_at });
    }
  }
  return { posts, hasMore: data.length > pageSize, views };
}

/** Daily total views for the workspace, or null when the snapshot migration is missing. */
export async function getDailyViews(days = 14) {
  if (samplePublishing()) return demoDaily(days);
  const workspace = await getActivityWorkspace();
  if (!workspace) return null;
  const { data, error } = await createSupabaseAdminClient().rpc("workspace_daily_views", { p_workspace: workspace, p_days: days, p_today: reportDate() });
  if (error) return null;
  return (data as { day: string; views: number }[]).map((row) => ({ day: row.day, views: Number(row.views) }));
}

export type DestinationMetrics = {
  id: string;
  platform: string;
  accountName: string;
  status: string;
  metrics: PostMetrics;
  note?: string;
};

type Target = { id: string; platform: string; status: string; provider_post_id: string | null; social_account_id: string };
type AccountRow = { id: string; platform: string; display_name: string; account_token_ciphertext: string | null; metadata?: unknown; social_connections: unknown };
type Connection = { id: string; provider: string; status: string; scopes: string[]; expires_at: string | null; access_token_ciphertext: string; refresh_token_ciphertext: string | null };

async function loadAccounts(workspace: string, accountIds: string[]) {
  if (!accountIds.length) return [] as AccountRow[];
  const { data, error } = await createSupabaseAdminClient().from("social_accounts")
    .select("id,platform,display_name,account_token_ciphertext,metadata,social_connections!inner(id,provider,status,scopes,expires_at,access_token_ciphertext,refresh_token_ciphertext,workspace_id)")
    .eq("workspace_id", workspace).eq("social_connections.workspace_id", workspace).in("id", accountIds);
  if (error) throw error;
  return data as AccountRow[];
}

/** Platforms that rate-limited us during this run: later posts skip them instead of making it worse. */
type RunState = { limited: Set<string> };
const family = (platform: string) => platform === "youtube" ? "google" : "meta";

/** Reads one destination's current counts from its platform. Never throws: problems become a note. */
async function measureTarget(target: Target, account: AccountRow | undefined, run: RunState, mediaType?: string): Promise<DestinationMetrics> {
  const row: DestinationMetrics = { id: target.id, platform: target.platform, status: target.status,
    accountName: account?.display_name ?? "Social account", metrics: {} };
  if (target.status !== "published") return { ...row, note: "This destination was not published." };
  if (!target.provider_post_id) return { ...row, note: "The provider did not return a post ID." };
  // Post numbers need LinkedIn's restricted analytics permissions, which this app does not request.
  if (target.platform === "linkedin") return { ...row, note: "LinkedIn does not share post numbers with this app. See them on the post in LinkedIn." };
  const connection = account?.social_connections as Connection | undefined;
  if (!account || account.platform !== target.platform || !connection || connection.status !== "active") {
    return { ...row, note: "Reconnect this account to load analytics." };
  }
  // Instagram accounts connected without a Facebook Page use the connection's own token.
  const loginKind = instagramLoginKind(connection.provider, account.metadata);
  const instagramLogin = loginKind === "instagram";
  const isMeta = !loginKind && (row.platform === "facebook" || row.platform === "instagram");
  const ciphertext = isMeta ? account.account_token_ciphertext : connection.access_token_ciphertext;
  if (!ciphertext) return { ...row, note: "Reconnect this account to refresh its analytics access." };
  if (run.limited.has(family(row.platform))) return { ...row, note: "Skipped: the platform's rate limit was reached. It will update on the next run." };
  try {
    const token = row.platform === "youtube" ? await getValidGoogleAccessToken(connection)
      : instagramLogin ? await getValidInstagramToken(connection)
      : await decryptSecret(ciphertext);
    const metrics = await fetchPlatformPostMetrics(row.platform, target.provider_post_id, token, mediaType, instagramLogin);
    return { ...row, metrics, note: Object.values(metrics).some((value) => value !== undefined)
      ? undefined
      : "The provider returned no metrics. Check the account permissions or try again later." };
  } catch (error) {
    if (!(error instanceof ProviderError)) return { ...row, note: "Analytics are temporarily unavailable for this connection." };
    if (error.reconnect) await markConnectionExpired(connection.id);
    if (error.kind === "rate_limit") run.limited.add(family(row.platform));
    return { ...row, note: error.message };
  }
}

/** Measures every destination of a post, five at a time to stay inside provider rate limits. */
async function measurePost(workspace: string, targets: Target[], run: RunState, mediaType?: string) {
  const accounts = await loadAccounts(workspace, [...new Set(targets.map((target) => target.social_account_id))]);
  const destinations: DestinationMetrics[] = [];
  for (let index = 0; index < targets.length; index += 5) {
    destinations.push(...await Promise.all(targets.slice(index, index + 5)
      .map((target) => measureTarget(target, accounts.find(({ id }) => id === target.social_account_id), run, mediaType))));
  }
  return destinations;
}

/** Saves today's counts. Rows with no numbers are skipped so a failed read never overwrites a good one. */
async function saveSnapshots(workspace: string, postId: string, destinations: DestinationMetrics[]) {
  const capturedOn = reportDate();
  const rows = destinations.filter(({ metrics }) => Object.values(metrics).some((value) => value !== undefined)).map((destination) => ({
    post_target_id: destination.id, post_id: postId, workspace_id: workspace, platform: destination.platform, captured_on: capturedOn,
    views: destination.metrics.views ?? null, impressions: destination.metrics.impressions ?? null, reach: destination.metrics.reach ?? null,
    reactions: destination.metrics.reactions ?? null, comments: destination.metrics.comments ?? null, shares: destination.metrics.shares ?? null,
    captured_at: new Date().toISOString(),
  }));
  if (!rows.length) return 0;
  const admin = createSupabaseAdminClient();
  const { error } = await admin.from("post_metric_snapshots").upsert(rows, { onConflict: "post_target_id,captured_on" });
  if (error) throw error;
  // Account ranking reads the latest counts from post_targets, so keep them in step with the snapshot.
  const fetchedAt = new Date().toISOString();
  await Promise.all(destinations.filter(({ metrics }) => Object.values(metrics).some((value) => value !== undefined))
    .map(async ({ id, metrics }) => {
      const { error: targetError } = await admin.from("post_targets").update({ metrics, metrics_fetched_at: fetchedAt }).eq("id", id);
      if (targetError) throw targetError;
    }));
  return rows.length;
}

export async function getPostAnalytics(postId: string) {
  if (samplePublishing()) {
    const post = demoPosts.find((entry) => entry.id === postId && entry.published_at);
    return post ? { title: post.title, content: post.content, publishedAt: post.published_at, history: [] as { day: string; views: number }[], destinations: post.post_targets.map((target): DestinationMetrics => { const count = demoMetrics(post.id, target.platform); return { id: target.id, platform: target.platform, accountName: target.social_accounts.display_name, status: target.status, metrics: target.status === "published" ? { views: count.views, reach: count.reach, reactions: count.reactions, comments: count.comments, shares: count.shares } : {}, ...(target.error_message && { note: target.error_message }) }; }) } : null;
  }
  const workspace = await getActivityWorkspace();
  if (workspace === null) return "sign-in" as const;
  if (!workspace) return null;
  const admin = createSupabaseAdminClient();
  const { data: post, error } = await admin.from("posts")
    .select("id,title,content,published_at,metadata,post_targets(id,platform,status,provider_post_id,social_account_id)")
    .eq("workspace_id", workspace).eq("id", postId).in("status", ["published", "partially_failed"]).maybeSingle();
  if (error) throw error;
  if (!post) return null;

  const destinations = await measurePost(workspace, post.post_targets as Target[], { limited: new Set() }, (post.metadata as { mediaType?: string } | null)?.mediaType);
  // Opening the page refreshes today's snapshot; history is optional until the migration is applied.
  await saveSnapshots(workspace, post.id, destinations).catch(() => 0);
  const { data: history } = await admin.from("post_metric_snapshots").select("captured_on,views")
    .eq("post_id", post.id).order("captured_on", { ascending: false }).limit(200);
  const byDay = new Map<string, number>();
  for (const row of history ?? []) if (row.views !== null) byDay.set(row.captured_on, (byDay.get(row.captured_on) ?? 0) + Number(row.views));
  return { title: post.title, content: post.content, publishedAt: post.published_at, destinations,
    history: [...byDay].slice(0, 30).map(([day, views]) => ({ day, views })) };
}

/**
 * Saves today's counts for recent published posts. Used by the daily cron (all workspaces)
 * and by "Refresh now" (one workspace).
 * ponytail: newest 200 posts from the last 90 days per run; page through posts if a workspace outgrows that.
 */
/**
 * Current counts for every destination of one post. For trusted server callers that have already
 * resolved the workspace (the content studio's interval snapshots). Does not save anything.
 */
export async function measurePostForWorkspace(workspace: string, postId: string) {
  const { data: post, error } = await createSupabaseAdminClient().from("posts")
    .select("id,metadata,post_targets(id,platform,status,provider_post_id,social_account_id)")
    .eq("id", postId).eq("workspace_id", workspace).maybeSingle();
  if (error) throw error;
  if (!post) return [];
  return measurePost(workspace, post.post_targets as Target[], { limited: new Set() }, (post.metadata as { mediaType?: string } | null)?.mediaType);
}

export async function collectMetricSnapshots(workspaceId?: string) {
  const since = new Date(Date.now() - 90 * 86_400_000).toISOString();
  let query = createSupabaseAdminClient().from("posts")
    .select("id,workspace_id,metadata,post_targets(id,platform,status,provider_post_id,social_account_id)")
    .in("status", ["published", "partially_failed"]).gte("published_at", since)
    .order("published_at", { ascending: false }).limit(200);
  if (workspaceId) query = query.eq("workspace_id", workspaceId);
  const { data: posts, error } = await query;
  if (error) throw error;

  let saved = 0;
  let failed = 0;
  const run: RunState = { limited: new Set() };
  for (const post of posts) {
    if (run.limited.size === 2) break; // Both platform families are rate-limited: stop and keep what we saved.
    try {
      const destinations = await measurePost(post.workspace_id, post.post_targets as Target[], run, (post.metadata as { mediaType?: string } | null)?.mediaType);
      saved += await saveSnapshots(post.workspace_id, post.id, destinations);
    } catch (error) {
      failed++;
      console.error("Metric snapshot failed", { postId: post.id, error: getErrorMessage(error) });
    }
  }
  return { posts: posts.length, saved, failed, rateLimited: [...run.limited] };
}
