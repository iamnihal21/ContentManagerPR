import type { PostMetrics } from "./analytics-providers.ts";

/** 1 means today: since midnight UTC. */
export const insightRanges = [1, 7, 28] as const;
export type InsightRange = (typeof insightRanges)[number];
/** Best day and time are only suggested once there is enough history to mean something. */
export const minPostsForBestTime = 6;
const minPostsPerSlot = 2;
const day = 86400_000;

export const rangeLabel = (range: InsightRange) => range === 1 ? "Today" : `Last ${range} days`;

/** Midnight UTC at the start of the period. The period ends now, so "Last 7 days" is today plus the 6 days before. */
export function periodStart(range: InsightRange, now = Date.now()) {
  const today = new Date(now);
  return Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()) - (range - 1) * day;
}

export type InsightRow = {
  targetId: string;
  postId: string;
  title: string | null;
  content: string;
  platform: string;
  accountId?: string;
  accountName: string;
  publishedAt: string;
  mediaType?: string;
  metrics: PostMetrics | null;
};

export type PeriodSummary = {
  posts: number;
  measuredPosts: number;
  /** Posts whose platform reported likes, comments or shares. A platform that hides them reports none. */
  engagementPosts: number;
  views: number;
  engagement: number;
  /** Likes or reactions, comments and shares, summed over posts that reported engagement. */
  likes: number;
  comments: number;
  shares: number;
  engagementPerPost?: number;
  /** Engagement divided by views, over posts that reported views. */
  engagementRate?: number;
};

export type Slot = { label: string; posts: number; engagementPerPost?: number; best: boolean };

export function engagementOf(metrics: PostMetrics) {
  return (metrics.reactions ?? 0) + (metrics.comments ?? 0) + (metrics.shares ?? 0);
}

/** Missing engagement is not zero engagement: a platform may only report views or impressions. */
export function hasEngagement(metrics: PostMetrics | null): metrics is PostMetrics {
  return Boolean(metrics) && [metrics!.reactions, metrics!.comments, metrics!.shares].some((value) => value !== undefined);
}

export function viewsOf(metrics: PostMetrics) {
  return metrics.views ?? metrics.impressions;
}

export function postTypeOf(row: Pick<InsightRow, "platform" | "mediaType">) {
  if (row.platform === "youtube" || row.mediaType?.startsWith("video/")) return "Video";
  if (row.mediaType?.startsWith("image/")) return "Image";
  return "Text";
}

export function parseRange(value: string | undefined): InsightRange {
  const parsed = Number(value);
  return insightRanges.find((range) => range === parsed) ?? 28;
}

function summarize(rows: InsightRow[]): PeriodSummary {
  const summary: PeriodSummary = { posts: rows.length, measuredPosts: 0, engagementPosts: 0, views: 0, engagement: 0, likes: 0, comments: 0, shares: 0 };
  let rateViews = 0, rateEngagement = 0;
  for (const { metrics } of rows) {
    if (!metrics) continue;
    summary.measuredPosts++;
    const views = viewsOf(metrics);
    summary.views += views ?? 0;
    if (!hasEngagement(metrics)) continue;
    const engagement = engagementOf(metrics);
    summary.engagementPosts++;
    summary.engagement += engagement;
    summary.likes += metrics.reactions ?? 0;
    summary.comments += metrics.comments ?? 0;
    summary.shares += metrics.shares ?? 0;
    if (views) { rateViews += views; rateEngagement += engagement; }
  }
  if (summary.engagementPosts) summary.engagementPerPost = summary.engagement / summary.engagementPosts;
  if (rateViews) summary.engagementRate = rateEngagement / rateViews;
  return summary;
}

function slots(labels: string[], rows: InsightRow[], slotOf: (row: InsightRow) => number, allowBest: boolean): Slot[] {
  const totals = labels.map(() => ({ posts: 0, engagement: 0 }));
  for (const row of rows) {
    if (!hasEngagement(row.metrics)) continue;
    const slot = totals[slotOf(row)];
    slot.posts++;
    slot.engagement += engagementOf(row.metrics);
  }
  const result = labels.map((label, index) => ({ label, posts: totals[index].posts, best: false,
    engagementPerPost: totals[index].posts ? totals[index].engagement / totals[index].posts : undefined }));
  const eligible = result.filter((slot) => slot.posts >= minPostsPerSlot && slot.engagementPerPost);
  if (allowBest && eligible.length) {
    eligible.reduce((best, slot) => (slot.engagementPerPost! > best.engagementPerPost! ? slot : best)).best = true;
  }
  return result;
}

const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const hourBlocks = ["00-04", "04-08", "08-12", "12-16", "16-20", "20-24"];

export type InsightAccount = { id: string; name: string; platform: string };

/**
 * Aggregates published destinations into the analytics dashboard. All times are UTC.
 * The previous period is the same stretch of time one period earlier, so "Today" at 10:00
 * compares with yesterday until 10:00, not with all of yesterday.
 */
export function buildInsights(rows: InsightRow[], range: InsightRange, now = Date.now(), accounts: InsightAccount[] = []) {
  const firstDay = periodStart(range, now), shift = range * day;
  const within = (row: InsightRow, from: number, to: number) => Date.parse(row.publishedAt) >= from && Date.parse(row.publishedAt) <= to;
  const current = rows.filter((row) => within(row, firstDay, now));
  const previous = rows.filter((row) => within(row, firstDay - shift, now - shift));

  const daily = Array.from({ length: range }, (_, index) => ({ date: new Date(firstDay + index * day).toISOString().slice(0, 10), posts: 0, views: 0, engagement: 0 }));
  for (const row of current) {
    const bucket = daily[Math.floor((Date.parse(row.publishedAt) - firstDay) / day)];
    if (!bucket) continue;
    bucket.posts++;
    if (row.metrics) { bucket.views += viewsOf(row.metrics) ?? 0; bucket.engagement += engagementOf(row.metrics); }
  }

  const summary = summarize(current);
  const allowBest = summary.engagementPosts >= minPostsForBestTime;
  const grouped = (keyOf: (row: InsightRow) => string) => {
    const groups = new Map<string, InsightRow[]>();
    for (const row of current) groups.set(keyOf(row), [...(groups.get(keyOf(row)) ?? []), row]);
    return [...groups].map(([key, groupRows]) => ({ key, ...summarize(groupRows) }))
      .sort((a, b) => (b.engagementPerPost ?? -1) - (a.engagementPerPost ?? -1) || b.posts - a.posts || a.key.localeCompare(b.key));
  };

  const topPosts = current.filter((row) => hasEngagement(row.metrics))
    .map((row) => {
      const views = viewsOf(row.metrics!), engagement = engagementOf(row.metrics!);
      return { ...row, views, engagement, engagementRate: views ? engagement / views : undefined };
    })
    .sort((a, b) => b.engagement - a.engagement || (b.views ?? 0) - (a.views ?? 0) || b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, 10);

  // One row per connected account, including accounts that published nothing in the period.
  const byAccount = new Map<string, { name: string; platform: string; rows: InsightRow[] }>();
  for (const account of accounts) byAccount.set(account.id, { name: account.name, platform: account.platform, rows: [] });
  for (const row of current) {
    const key = row.accountId ?? `${row.platform}:${row.accountName}`;
    const entry = byAccount.get(key) ?? { name: row.accountName, platform: row.platform, rows: [] };
    entry.rows.push(row);
    byAccount.set(key, entry);
  }
  const accountRows = [...byAccount].map(([key, entry]) => ({ key, name: entry.name, platform: entry.platform, ...summarize(entry.rows) }))
    .sort((a, b) => b.views - a.views || b.engagement - a.engagement || b.posts - a.posts || a.name.localeCompare(b.name));

  return {
    range,
    summary,
    accounts: accountRows,
    previous: summarize(previous),
    daily,
    weekdays: slots(weekdays, current, (row) => (new Date(row.publishedAt).getUTCDay() + 6) % 7, allowBest),
    hours: slots(hourBlocks, current, (row) => Math.floor(new Date(row.publishedAt).getUTCHours() / 4), allowBest),
    postTypes: grouped(postTypeOf),
    platforms: grouped((row) => row.platform),
    topPosts,
  };
}

export type Insights = ReturnType<typeof buildInsights>;

/** Spreadsheet apps run cells that start with these characters as formulas. */
function csvCell(value: string | number | undefined) {
  let text = value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

export function insightsCsv(rows: InsightRow[]) {
  const header = ["Published (UTC)", "Platform", "Account", "Post", "Type", "Views", "Impressions", "Reach", "Likes or reactions", "Comments", "Shares", "Engagement", "Engagement rate"];
  const lines = rows.map((row) => {
    const metrics = row.metrics ?? {};
    const views = row.metrics ? viewsOf(row.metrics) : undefined;
    const engagement = hasEngagement(row.metrics) ? engagementOf(row.metrics) : undefined;
    return [row.publishedAt, row.platform, row.accountName, (row.title || row.content).slice(0, 500), postTypeOf(row),
      metrics.views, metrics.impressions, metrics.reach, metrics.reactions, metrics.comments, metrics.shares, engagement,
      views && engagement !== undefined ? (engagement / views).toFixed(4) : undefined].map(csvCell).join(",");
  });
  return [header.map(csvCell).join(","), ...lines].join("\r\n");
}
