import { APP_NAME } from "@/lib/brand";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ActivityGate, PublishingSchemaNotice } from "@/components/dashboard/publishing-activity";
import { getPublishingActivity } from "@/lib/publishing-activity";
import { getDailyViews, getPostAnalyticsList } from "@/lib/post-analytics";
import { RefreshViewsButton } from "@/components/dashboard/refresh-views-button";
import { platformName } from "@/lib/analytics-providers";
import { InsightsDashboard } from "@/components/analytics/insights-dashboard";
import { getAnalyticsInsights, parsePlatform } from "@/lib/analytics-insights";
import { parseRange } from "@/lib/insights";

export const dynamic = "force-dynamic";
export const metadata = { title: "Analytics" };

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ page?: string; range?: string; platform?: string }> }) {
  const query = await searchParams;
  const requestedPage = Number(query.page);
  const range = parseRange(query.range);
  const platform = parsePlatform(query.platform);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 && requestedPage <= 100_000 ? requestedPage : 1;
  const posts = await getPublishingActivity("analytics");
  if (posts === "missing-post-title") return <div className="space-y-6">
    <h1 className="text-2xl font-semibold tracking-tight">Analytics</h1>
    <PublishingSchemaNotice />
  </div>;
  const [library, daily, performance] = posts === null ? [null, null, null]
    : await Promise.all([getPostAnalyticsList(page), getDailyViews(14), getAnalyticsInsights(range, platform)]);
  const today = daily?.at(-1)?.views ?? 0;
  const gained = (days: number) => daily && daily.length > days ? today - daily[daily.length - 1 - days].views : null;
  const format = (value: number | null) => value === null ? "—" : value.toLocaleString("en");
  const totals = new Map<string, { published: number; failed: number }>();
  for (const post of posts ?? []) {
    for (const { platform, status } of post.post_targets) {
      if (status !== "published" && status !== "failed") continue;
      const counts = totals.get(platform) ?? { published: 0, failed: 0 };
      if (status === "published") counts.published++;
      else counts.failed++;
      totals.set(platform, counts);
    }
  }
  return <div className="space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-2xl font-semibold tracking-tight">Analytics</h1>
        <p className="mt-1 text-sm text-muted">Views are saved every day at 9:00 AM and 11:30 PM IST for posts from the last 90 days. Refresh to pull the latest numbers now.</p></div>
      <div className="flex items-center gap-3">
        <Link href="/analytics/accounts" className="inline-flex items-center gap-1 text-sm font-medium text-brand-300 hover:underline">Top accounts <ArrowRight className="size-4" aria-hidden /></Link>
        {posts !== null && <RefreshViewsButton />}
      </div>
    </header>
    {performance === "missing-metrics" ? <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">Account metrics need a database update. In the Supabase SQL editor, run <code className="break-all">202612070001_target_metrics.sql</code>, then reload.</p>
      : performance && <InsightsDashboard insights={performance.insights} platforms={performance.platforms} platform={platform} truncated={performance.truncated} />}
    {posts !== null && (daily === null
      ? <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">Views history needs a database update. In the Supabase SQL editor, run <code className="break-all">202612110001_post_metric_snapshots.sql</code>, then reload.</p>
      : <section className="space-y-3" aria-labelledby="views-heading">
        <h2 id="views-heading" className="sr-only">Views</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {[["Total views", today], ["Gained in 7 days", gained(7)], ["Gained since yesterday", gained(1)]].map(([label, value]) => (
            <div key={label as string} className="stat-tile"><p className="text-sm text-muted">{label}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{format(value as number | null)}</p></div>
          ))}
        </div>
        <div className="table-wrap">
          <table className="data-table min-w-[520px]">
            <thead><tr><th scope="col">Date (IST)</th><th scope="col" className="num">Total views</th><th scope="col" className="num">Change</th><th scope="col" className="w-1/2"><span className="sr-only">Trend</span></th></tr></thead>
            <tbody>
              {[...daily].reverse().map((row, index, rows) => {
                const previous = rows[index + 1]?.views;
                const change = previous === undefined ? null : row.views - previous;
                const peak = Math.max(1, ...daily.map(({ views }) => views));
                return <tr key={row.day}>
                  <th scope="row" className="whitespace-nowrap font-medium">{row.day}</th>
                  <td className="num">{format(row.views)}</td>
                  <td className={`num ${change && change > 0 ? "text-emerald-700" : "text-muted"}`}>{change === null ? "—" : `${change > 0 ? "+" : ""}${change.toLocaleString("en")}`}</td>
                  <td><div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-raised"><div className="h-full bg-brand-400" style={{ width: `${100 * row.views / peak}%` }} /></div></td>
                </tr>;
              })}
            </tbody>
          </table>
        </div>
        {today === 0 && <p className="text-sm text-muted">No views saved yet. Publish a post, then use Refresh views or wait for the daily update.</p>}
      </section>)}
    {posts !== null && <h2 className="text-base font-semibold">Publishing results, last 30 days</h2>}
    {posts === null ? <ActivityGate /> : totals.size === 0
      ? <p className="rounded-xl bg-panel p-5 text-muted">Your publishing results will appear here after your first post.</p>
      : <div className="table-wrap">
        <table className="data-table">
          <thead><tr><th scope="col">Platform</th><th scope="col" className="num">Published</th><th scope="col" className="num">Failed</th></tr></thead>
          <tbody>
            {[...totals].sort(([a], [b]) => a.localeCompare(b)).map(([platform, counts]) =>
              <tr key={platform}><th scope="row" className="font-medium">{platformName(platform)}</th><td className="num">{counts.published}</td><td className={`num ${counts.failed ? "text-rose-700" : ""}`}>{counts.failed}</td></tr>)}
          </tbody>
        </table>
      </div>}
    {library && <section className="space-y-3" aria-labelledby="published-posts">
      <div>
        <h2 id="published-posts" className="text-base font-semibold">Posts</h2>
        <p className="mt-1 text-sm text-muted">Open a post to see metrics for each account it was published to.</p>
      </div>
      <div className="table-wrap">
        <table className="data-table min-w-[720px]">
          <thead><tr><th scope="col">Post</th><th scope="col">Published (UTC)</th><th scope="col">Platforms</th><th scope="col" className="num">Views</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>
            {library.posts.map((post) => (
              <tr key={post.id}>
                <th scope="row" className="max-w-md"><Link href={`/analytics/${post.id}`} prefetch={false} className="line-clamp-2 break-words font-medium text-ink hover:underline">{post.title || post.content || "Media post"}</Link></th>
                <td className="whitespace-nowrap text-muted">{post.published_at ? new Date(post.published_at).toISOString().slice(0, 10) : "—"}</td>
                <td><div className="flex flex-wrap gap-1">{[...new Set(post.post_targets.filter((target) => target.status === "published").map((target) => platformName(target.platform)))].map((name) => <span key={name} className="badge">{name}</span>)}</div></td>
                <td className="num" title={library.views.get(post.id) ? `Updated ${new Date(library.views.get(post.id)!.capturedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST` : "Not measured yet"}>{format(library.views.get(post.id)?.views ?? null)}</td>
                <td className="text-right"><Link href={`/analytics/${post.id}`} prefetch={false} className="text-sm font-medium text-brand-300 hover:underline">View</Link></td>
              </tr>
            ))}
            {library.posts.length === 0 && <tr><td colSpan={5} className="py-10 text-center text-muted">{page === 1 ? `Publish a post in ${APP_NAME} to see its analytics here.` : "There are no posts on this page."}</td></tr>}
          </tbody>
        </table>
      </div>
      {(page > 1 || library.hasMore) && <nav className="flex items-center gap-4 text-sm" aria-label="Post analysis pages">
        {page > 1 && <Link className="text-brand-300 underline" href={`/analytics?page=${page - 1}`}>Previous page</Link>}
        <span className="text-muted">Page {page}</span>
        {library.hasMore && <Link className="text-brand-300 underline" href={`/analytics?page=${page + 1}`}>Next page</Link>}
      </nav>}
    </section>}
  </div>;
}
