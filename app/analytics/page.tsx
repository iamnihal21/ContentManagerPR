import { APP_NAME } from "@/lib/brand";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Download } from "lucide-react";
import { ActivityGate, PublishingSchemaNotice } from "@/components/dashboard/publishing-activity";
import { RefreshViewsButton } from "@/components/dashboard/refresh-views-button";
import { InsightsDashboard } from "@/components/analytics/insights-dashboard";
import { LineChart } from "@/components/analytics/line-chart";
import { buttonClass } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { PlatformMark } from "@/components/ui/platform-mark";
import { getAnalyticsInsights, parsePlatform } from "@/lib/analytics-insights";
import { platformName } from "@/lib/analytics-providers";
import { perDay } from "@/lib/chart";
import { insightRanges, parseRange, rangeLabel, type Insights } from "@/lib/insights";
import { getDailyViews, getPostAnalyticsList } from "@/lib/post-analytics";
import { getPublishingActivity } from "@/lib/publishing-activity";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Analytics" };

const short = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });

/** Name, bar and figure per row; the leading rows get the strong colour. */
function Bars({ rows, strong = 1, tone = "plain" }: { rows: { key: string; label: ReactNode; value: number; display: string }[]; strong?: number; tone?: "plain" | "pink" }) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  return <ul className="grid gap-2.5">{rows.map((row, index) => <li key={row.key} className="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)_3.5rem] items-center gap-3 text-sm sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)_3.5rem]">
    <span className="truncate">{row.label}</span>
    <i aria-hidden className={`block h-3.5 rounded-md ${tone === "pink" ? index < strong ? "bg-human" : "bg-pk-ink" : index < strong ? "bg-em" : "bg-ink"}`} style={{ width: `${Math.max(2, 100 * row.value / max)}%` }} />
    <em className="text-right font-semibold not-italic">{row.display}</em>
  </li>)}</ul>;
}

/** The one thing worth knowing this period, in a pink band. */
function Finding({ insights }: { insights: Insights }) {
  const top = [...new Map(insights.topPosts.map((post) => [post.postId, post])).values()];
  const byPost = new Map<string, { title: string; views: number }>();
  for (const post of top) byPost.set(post.postId, { title: post.title || post.content || "Media post", views: 0 });
  for (const row of insights.topPosts) byPost.get(row.postId)!.views += row.views ?? 0;
  const ranked = [...byPost].sort(([, a], [, b]) => b.views - a.views).slice(0, 5);
  const platforms = insights.platforms.filter((group) => group.views > 0).sort((a, b) => b.views - a.views);
  const total = platforms.reduce((sum, group) => sum + group.views, 0);
  const lead = platforms[0];
  return <section className="mb-4 grid items-center gap-6 rounded-[20px] bg-pk p-[clamp(22px,3vw,34px)] text-[#3d0718] md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
    <div>
      <h2 className="text-[clamp(1.375rem,2.6vw,2rem)] font-bold leading-tight">{lead && total ? `${platformName(lead.key)} brings ${Math.round(100 * lead.views / total)}% of your views` : "Your first findings appear once posts are measured"}</h2>
      <p className="mt-2.5 text-[#6b2039]">{ranked.length ? `Your most watched videos, ${rangeLabel(insights.range).toLowerCase()}. This summary is what Claude should read before it picks the next topic.` : `Publish a few videos from ${APP_NAME} and the strongest topics, hooks and platforms show up here.`}</p>
    </div>
    {ranked.length > 0 && <Bars tone="pink" strong={2} rows={ranked.map(([id, post]) => ({ key: id, label: post.title, value: post.views, display: short.format(post.views) }))} />}
  </section>;
}

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ page?: string; range?: string; platform?: string }> }) {
  const query = await searchParams;
  const requestedPage = Number(query.page);
  const range = parseRange(query.range);
  const platform = parsePlatform(query.platform);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 && requestedPage <= 100_000 ? requestedPage : 1;
  const posts = await getPublishingActivity("analytics");
  if (posts === "missing-post-title") return <><PageHeader title="Analytics" /><PublishingSchemaNotice /></>;
  if (posts === null) return <><PageHeader title="Analytics" /><ActivityGate /></>;
  const [library, daily, performance] = await Promise.all([getPostAnalyticsList(page), getDailyViews(31), getAnalyticsInsights(range, platform)]);
  const format = (value: number | null | undefined) => value === null || value === undefined ? "—" : value.toLocaleString("en-IN");
  const insights = performance && performance !== "missing-metrics" ? performance.insights : null;
  const shares = insights ? insights.platforms.filter((group) => group.views > 0).sort((a, b) => b.views - a.views) : [];
  const shareTotal = shares.reduce((sum, group) => sum + group.views, 0);
  const rangeHref = (value: number) => `/analytics?${new URLSearchParams({ range: String(value), ...(platform && { platform }) })}`;

  return <>
    <PageHeader title="Analytics" description="What works, so the next videos from Claude get better. Views are saved every day at 9:00 AM and 11:30 PM IST.">
      <nav className="flex flex-wrap gap-2" aria-label="Date range">
        {insightRanges.map((value) => <Link key={value} href={rangeHref(value)} className="chip" aria-current={value === range ? "page" : undefined}>{rangeLabel(value)}</Link>)}
      </nav>
    </PageHeader>
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <RefreshViewsButton />
      <a href={`/api/analytics/export?${new URLSearchParams({ range: String(range), ...(platform && { platform }) })}`} className={buttonClass("secondary", "sm")}><Download className="size-4" aria-hidden />Export CSV</a>
      <Link href="/analytics/accounts" className={buttonClass("ghost", "sm")}>Top accounts <ArrowRight className="size-4" aria-hidden /></Link>
    </div>

    {performance === "missing-metrics" && <p role="status" className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">Account metrics need a database update. In the Supabase SQL editor, run <code className="break-all">202612070001_target_metrics.sql</code>, then reload.</p>}
    {insights && <Finding insights={insights} />}

    <section className="mb-4 grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <div className="card">
        <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="section-title">Views per day</h2><span className="text-[13px] text-muted">All accounts, last 30 days</span></div>
        {daily === null ? <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">Views history needs a database update. In the Supabase SQL editor, run <code className="break-all">202612110001_post_metric_snapshots.sql</code>, then reload.</p> : <>
          <LineChart points={perDay(daily)} label="Views per day over the last 30 days" />
          <details className="mt-3 text-sm"><summary className="cursor-pointer font-semibold text-brand-300">Show as table</summary>
            <table className="mt-2 w-full"><thead className="text-muted"><tr><th scope="col" className="py-1 text-left font-semibold">Date (IST)</th><th scope="col" className="py-1 text-right font-semibold">Total views</th><th scope="col" className="py-1 text-right font-semibold">That day</th></tr></thead>
              <tbody>{[...daily].reverse().map((row, index, rows) => { const before = rows[index + 1]?.views; return <tr key={row.day} className="border-t border-line-soft"><td className="py-1">{row.day}</td><td className="num py-1 text-right">{format(row.views)}</td><td className="num py-1 text-right">{before === undefined ? "—" : `+${format(row.views - before)}`}</td></tr>; })}</tbody></table>
          </details>
        </>}
      </div>
      <div className="card">
        <h2 className="section-title mb-3.5">Where the views come from</h2>
        {shareTotal ? <Bars rows={shares.map((group) => ({ key: group.key, label: <span className="flex items-center gap-2"><PlatformMark platform={group.key} />{platformName(group.key)}</span>, value: group.views, display: `${Math.round(100 * group.views / shareTotal)}%` }))} />
          : <p className="rounded-xl bg-raised p-4 text-sm text-muted">No views measured in this period yet.</p>}
      </div>
    </section>

    {insights && performance !== "missing-metrics" && performance && <InsightsDashboard insights={insights} platforms={performance.platforms} platform={platform} truncated={performance.truncated} />}

    {library && <section className="mt-6 space-y-3" aria-labelledby="published-posts">
      <div><h2 id="published-posts" className="section-title">Every post</h2><p className="section-description">Open a post to see its numbers on each account.</p></div>
      <div className="table-wrap px-2 py-1">
        <table className="data-table stack min-w-[720px]">
          <thead><tr><th scope="col">Post</th><th scope="col">Published</th><th scope="col">Platforms</th><th scope="col" className="num">Views</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>
            {library.posts.map((post) => (
              <tr key={post.id}>
                <th scope="row" data-label="Post" className="max-w-md"><Link href={`/analytics/${post.id}`} prefetch={false} className="line-clamp-2 break-words font-semibold text-ink hover:underline">{post.title || post.content || "Media post"}</Link></th>
                <td data-label="Published" className="whitespace-nowrap text-muted">{post.published_at ? new Date(post.published_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }) : "—"}</td>
                <td data-label="Platforms"><div className="flex flex-wrap gap-1">{[...new Set(post.post_targets.filter((target) => target.status === "published").map((target) => target.platform))].map((name) => <PlatformMark key={name} platform={name} />)}</div></td>
                <td data-label="Views" className="num" title={library.views.get(post.id) ? `Updated ${new Date(library.views.get(post.id)!.capturedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST` : "Not measured yet"}>{format(library.views.get(post.id)?.views)}</td>
                <td className="text-right"><Link href={`/analytics/${post.id}`} prefetch={false} className="text-sm font-semibold text-brand-300 hover:underline">Results</Link></td>
              </tr>
            ))}
            {library.posts.length === 0 && <tr><td colSpan={5} className="py-10 text-center text-muted">{page === 1 ? `Publish a post in ${APP_NAME} to see its analytics here.` : "There are no posts on this page."}</td></tr>}
          </tbody>
        </table>
      </div>
      {(page > 1 || library.hasMore) && <nav className="flex items-center gap-4 text-sm" aria-label="Post analysis pages">
        {page > 1 && <Link className="chip" href={`/analytics?page=${page - 1}`}>Previous page</Link>}
        <span className="text-muted">Page {page}</span>
        {library.hasMore && <Link className="chip" href={`/analytics?page=${page + 1}`}>Next page</Link>}
      </nav>}
    </section>}
  </>;
}
