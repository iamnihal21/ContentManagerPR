import { callProvider, ProviderError } from "./provider-errors.ts";
import { instagramGraphUrl } from "./social/instagram.ts";


export type PostMetrics = {
  views?: number;
  impressions?: number;
  reach?: number;
  reactions?: number;
  comments?: number;
  shares?: number;
};

export function platformName(platform: string) {
  const names: Record<string, string> = { youtube: "YouTube", facebook: "Facebook", instagram: "Instagram", linkedin: "LinkedIn" };
  return names[platform] ?? platform;
}

type Insight = {
  name: string;
  values?: { value?: unknown }[];
  total_value?: { value?: unknown };
};

function count(value: unknown): number | undefined {
  if (typeof value === "string" && /^\d+$/.test(value)) value = Number(value);
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

/**
 * Safe read with retries. A refused or unsupported metric gives null;
 * expired logins, rate limits and outages throw so the caller can react.
 */
async function read<T>(url: URL, token: string, label: string): Promise<T | null> {
  try {
    const family = url.hostname.endsWith("googleapis.com") ? "google" : "meta";
    return (await callProvider<T>(url, { family, label, retry: true, timeoutMs: 10_000, headers: { Authorization: `Bearer ${token}` } })).data;
  } catch (error) {
    // Keep partial numbers: one refused metric (e.g. insights permission) must not hide likes and comments.
    if (error instanceof ProviderError && (error.kind === "invalid" || error.kind === "permission")) return null;
    throw error;
  }
}

function endpoint(base: string, path: string, parameters: Record<string, string>) {
  const url = new URL(`${base}/${path}`);
  url.search = new URLSearchParams(parameters).toString();
  return url;
}

function metric(data: { data?: Insight[] } | null, name: string) {
  const row = data?.data?.find((item) => item.name === name);
  return count(row?.total_value?.value ?? row?.values?.at(-1)?.value);
}

export async function fetchPlatformPostMetrics(platform: string, externalId: string, token: string, mediaType?: string, instagramLogin = false): Promise<PostMetrics> {
  const id = encodeURIComponent(externalId);
  if (platform === "youtube") {
    const url = endpoint("https://www.googleapis.com/youtube/v3", "videos", { part: "statistics", id: externalId });
    const payload = await read<{ items?: { id: string; statistics?: Record<string, unknown> }[] }>(url, token, "YouTube");
    const stats = payload?.items?.find((item) => item.id === externalId)?.statistics;
    return { views: count(stats?.viewCount), reactions: count(stats?.likeCount), comments: count(stats?.commentCount) };
  }

  const graph = `https://graph.facebook.com/${process.env.META_GRAPH_VERSION || "v24.0"}`;
  if (platform === "instagram") {
    const base = instagramLogin ? instagramGraphUrl() : graph;
    const [insights, post] = await Promise.all([
      read<{ data?: Insight[] }>(endpoint(base, `${id}/insights`, { metric: "views,reach" }), token, "Instagram"),
      read<{ like_count?: unknown; comments_count?: unknown }>(endpoint(base, id, { fields: "like_count,comments_count" }), token, "Instagram"),
    ]);
    return { views: metric(insights, "views"), reach: metric(insights, "reach"),
      reactions: count(post?.like_count), comments: count(post?.comments_count) };
  }
  if (platform === "facebook") {
    const isVideo = mediaType === "video/mp4";
    const viewsField = isVideo ? "total_video_views" : "post_media_view";
    const [insights, post] = await Promise.all([
      read<{ data?: Insight[] }>(endpoint(graph, `${id}/${isVideo ? "video_insights" : "insights"}`,
        { metric: viewsField, period: "lifetime" }), token, "Facebook"),
      read<{ reactions?: { summary?: { total_count?: unknown } }; comments?: { summary?: { total_count?: unknown } } }>(
        endpoint(graph, id, { fields: "reactions.limit(0).summary(true),comments.limit(0).summary(true)" }), token, "Facebook"),
    ]);
    return { views: metric(insights, viewsField), reactions: count(post?.reactions?.summary?.total_count),
      comments: count(post?.comments?.summary?.total_count) };
  }
  return {};
}
