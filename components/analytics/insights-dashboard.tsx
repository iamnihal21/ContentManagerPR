import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Download, Info } from "lucide-react";
import { ColumnChart, DonutChart, formatNumber, formatPercent, MeterList, type MeterRow } from "@/components/analytics/charts";
import { platformName } from "@/lib/analytics-providers";
import { insightRanges, minPostsForBestTime, rangeLabel, type InsightRange, type Insights, type PeriodSummary, type Slot } from "@/lib/insights";

const dateLabel = (date: string) => new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(date));

function change(current: number | undefined, previous: number | undefined, against: string, points = false) {
  if (current === undefined || previous === undefined || (!points && previous === 0)) return { text: "No earlier data to compare", tone: "text-faint" };
  const delta = points ? (current - previous) * 100 : (current - previous) / previous * 100;
  if (Math.abs(delta) < 0.05) return { text: `No change ${against}`, tone: "text-muted" };
  return { up: delta > 0, text: `${Math.abs(delta).toFixed(1)}${points ? " pts" : "%"} ${against}`, tone: delta > 0 ? "text-emerald-700" : "text-rose-700" };
}

function Kpis({ summary, previous, range }: { summary: PeriodSummary; previous: PeriodSummary; range: InsightRange }) {
  const against = range === 1 ? "vs yesterday" : `vs prev. ${range} days`;
  const engaged = summary.engagementPosts > 0, engagedBefore = previous.engagementPosts > 0;
  const total = (key: "likes" | "comments" | "shares") => ({ value: engaged ? formatNumber(summary[key]) : "—", change: change(engaged ? summary[key] : undefined, engagedBefore ? previous[key] : undefined, against) });
  const tiles = [
    { label: "Posts", value: formatNumber(summary.posts), change: change(summary.posts, previous.posts, against) },
    { label: "Views", value: summary.measuredPosts ? formatNumber(summary.views) : "—", change: change(summary.measuredPosts ? summary.views : undefined, previous.measuredPosts ? previous.views : undefined, against) },
    { label: "Likes", ...total("likes") },
    { label: "Comments", ...total("comments") },
    { label: "Shares", ...total("shares") },
    { label: "Engagement rate", value: formatPercent(summary.engagementRate), change: change(summary.engagementRate, previous.engagementRate, against, true) },
  ];
  return <div className="grid overflow-hidden rounded-xl border border-line bg-panel sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 [&>*]:border-b [&>*]:border-line xl:[&>*]:border-b-0 xl:[&>*+*]:border-l">
    {tiles.map((tile) => <div key={tile.label} className="p-4 sm:p-5">
      <p className="eyebrow">{tile.label}</p>
      <p className="num mt-3 text-3xl font-medium">{tile.value}</p>
      <p className={`mt-1 flex items-center gap-0.5 text-xs ${tile.change.tone}`}>{"up" in tile.change && (tile.change.up ? <ArrowUpRight className="size-3.5 shrink-0" aria-label="Up" /> : <ArrowDownRight className="size-3.5 shrink-0" aria-label="Down" />)}{tile.change.text}</p>
    </div>)}
  </div>;
}

/** One row per account, Piqo style: the shaded bar behind the name shows views against the top account. */
function AccountTable({ accounts }: { accounts: Insights["accounts"] }) {
  const maxViews = Math.max(0, ...accounts.map((account) => account.views));
  const cell = "px-4 py-3 text-right num";
  const dash = (account: Insights["accounts"][number], value: number) => account.engagementPosts ? formatNumber(value) : "—";
  return <section className="overflow-hidden rounded-xl border border-line bg-panel" aria-labelledby="account-table">
    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-4 py-3">
      <h3 id="account-table" className="font-semibold">Accounts <span className="num text-sm font-normal text-faint">{accounts.length}</span></h3>
    </div>
    {accounts.length === 0 ? <p className="p-5 text-sm text-muted">Connect an account to see it here.</p> :
      <div className="overflow-x-auto">
        <table className="w-full min-w-[46rem] text-sm">
          <thead className="text-xs text-faint"><tr className="border-b border-line-soft">
            <th scope="col" className="px-4 py-2.5 text-left font-medium">Account</th>
            {["Posts", "Views", "Likes", "Comments", "Shares", "Eng. rate"].map((label) => <th key={label} scope="col" className="px-4 py-2.5 text-right font-medium">{label}</th>)}
          </tr></thead>
          <tbody className="divide-y divide-line-soft">
            {accounts.map((account) => <tr key={account.key} className="hover:bg-raised/60">
              <th scope="row" className="relative w-[34%] px-4 py-3 text-left font-normal">
                {maxViews > 0 && account.views > 0 && <span aria-hidden className="absolute inset-y-1.5 left-1.5 rounded-md bg-raised" style={{ width: `calc(${100 * account.views / maxViews}% - 0.75rem)` }} />}
                <span className="relative block truncate font-medium text-ink">{account.name}</span>
                <span className="relative block text-xs text-faint">{platformName(account.platform)}</span>
              </th>
              <td className={cell}>{formatNumber(account.posts)}</td>
              <td className={cell}>{account.measuredPosts ? formatNumber(account.views) : "—"}</td>
              <td className={cell}>{dash(account, account.likes)}</td>
              <td className={cell}>{dash(account, account.comments)}</td>
              <td className={cell}>{dash(account, account.shares)}</td>
              <td className={cell}>{formatPercent(account.engagementRate)}</td>
            </tr>)}
          </tbody>
        </table>
      </div>}
  </section>;
}

const slotRows = (slots: Slot[]): MeterRow[] => slots.map((slot) => ({ label: slot.label, value: slot.engagementPerPost,
  display: slot.engagementPerPost === undefined ? "—" : `${formatNumber(slot.engagementPerPost)} per post`,
  note: `${slot.posts} ${slot.posts === 1 ? "post" : "posts"}`, highlight: slot.best }));

export function InsightsDashboard({ insights, platforms, platform, truncated }: { insights: Insights; platforms: string[]; platform?: string; truncated: boolean }) {
  const { range, summary, previous } = insights;
  const href = (next: { range?: number; platform?: string | null }) => {
    const params = new URLSearchParams();
    params.set("range", String(next.range ?? range));
    const chosen = next.platform === undefined ? platform : next.platform;
    if (chosen) params.set("platform", chosen);
    return `/analytics?${params}`;
  };
  const pill = (active: boolean) => `inline-flex min-h-9 items-center rounded-md px-3 text-sm font-medium ${active ? "bg-brand-100 text-brand-300" : "text-muted hover:bg-raised"}`;
  const enoughForBestTime = summary.engagementPosts >= minPostsForBestTime;
  const bestDay = insights.weekdays.find((slot) => slot.best), bestHour = insights.hours.find((slot) => slot.best);

  return <section className="space-y-5" aria-labelledby="performance">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 id="performance" className="flex items-center gap-2 text-xl font-semibold">Performance <span tabIndex={0} title="Counts are lifetime totals of posts published in the selected period, from each platform. Engagement = likes + comments + shares. A dash means the platform did not report it. Times are UTC." aria-label="How these numbers are counted" className="text-faint hover:text-ink"><Info className="size-4" aria-hidden /></span></h2>
      <a href={`/api/analytics/export?${new URLSearchParams({ range: String(range), ...(platform && { platform }) })}`}
        className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-line-strong px-3 text-sm font-semibold text-secondary hover:bg-raised">
        <Download className="size-4" aria-hidden /> Export CSV
      </a>
    </div>
    <div className="flex flex-wrap gap-3">
      <nav className="inline-flex rounded-lg border border-line bg-panel p-1" aria-label="Date range">
        {insightRanges.map((value) => <Link key={value} href={href({ range: value })} aria-current={value === range ? "page" : undefined} className={pill(value === range)}>{rangeLabel(value)}</Link>)}
      </nav>
      {platforms.length > 1 && <nav className="inline-flex flex-wrap rounded-lg border border-line bg-panel p-1" aria-label="Platform">
        <Link href={href({ platform: null })} aria-current={!platform ? "page" : undefined} className={pill(!platform)}>All platforms</Link>
        {platforms.map((id) => <Link key={id} href={href({ platform: id })} aria-current={platform === id ? "page" : undefined} className={pill(platform === id)}>{platformName(id)}</Link>)}
      </nav>}
    </div>
    {truncated && <p className="text-xs text-muted">Showing the latest 5,000 posts only.</p>}

    <Kpis summary={summary} previous={previous} range={range} />

    <AccountTable accounts={insights.accounts} />

    {range > 1 && <div className="grid gap-4 xl:grid-cols-2">
      <ColumnChart title="Engagement by publish day (UTC)" unit="engagement"
        data={insights.daily.map((day) => ({ label: dateLabel(day.date), value: day.engagement, detail: `${dateLabel(day.date)}: ${formatNumber(day.engagement)} engagement from ${day.posts} ${day.posts === 1 ? "post" : "posts"}` }))} />
      <ColumnChart title="Views by publish day (UTC)" unit="views"
        data={insights.daily.map((day) => ({ label: dateLabel(day.date), value: day.views, detail: `${dateLabel(day.date)}: ${formatNumber(day.views)} views from ${day.posts} ${day.posts === 1 ? "post" : "posts"}` }))} />
    </div>}

    <div className="rounded-2xl border border-line bg-panel p-4 sm:p-5">
      <h3 className="font-semibold">Best time to post (UTC)</h3>
      {enoughForBestTime && (bestDay || bestHour)
        ? <p className="mt-1 text-lg font-medium">{[bestDay?.label, bestHour?.label].filter(Boolean).join(" · ")} <span className="text-sm font-normal text-faint">· {summary.engagementPosts} posts measured</span></p>
        : <p className="mt-1 text-sm text-muted">{enoughForBestTime ? "Not enough posts per slot yet" : `Needs ${minPostsForBestTime}+ posts with engagement (you have ${summary.engagementPosts})`}</p>}
    </div>
    {summary.engagementPosts > 0 && <div className="grid gap-4 xl:grid-cols-2">
      <DonutChart title="Engagement share · by platform" unit="engagements" centerLabel="Engagement"
        parts={insights.platforms.map((group) => ({ label: platformName(group.key), value: group.engagement }))} />
      <DonutChart title="Engagement share · by post type" unit="engagements" centerLabel="Engagement"
        parts={insights.postTypes.map((group) => ({ label: group.key, value: group.engagement }))} />
    </div>}
    <div className="grid gap-4 xl:grid-cols-2">
      <MeterList title="Avg. engagement per post · by weekday (UTC)" rows={slotRows(insights.weekdays)} empty={summary.engagementPosts ? undefined : "No posts with engagement data in this period yet."} />
      <MeterList title="Avg. engagement per post · by time of day (UTC)" rows={slotRows(insights.hours)} empty={summary.engagementPosts ? undefined : "No posts with engagement data in this period yet."} />
      <MeterList title="Avg. engagement per post · by post type" empty={summary.posts ? undefined : "No posts in this period yet."}
        rows={insights.postTypes.map((group, index) => ({ label: group.key, value: group.engagementPerPost, display: group.engagementPerPost === undefined ? "—" : `${formatNumber(group.engagementPerPost)} per post`, note: `${group.posts} ${group.posts === 1 ? "post" : "posts"}`, highlight: index === 0 && insights.postTypes.length > 1 && group.engagementPerPost !== undefined }))} />
      <MeterList title="Avg. engagement per post · by platform" empty={summary.posts ? undefined : "No posts in this period yet."}
        rows={insights.platforms.map((group, index) => ({ label: platformName(group.key), value: group.engagementPerPost, display: group.engagementPerPost === undefined ? "—" : `${formatNumber(group.engagementPerPost)} per post`, note: `${group.posts} ${group.posts === 1 ? "post" : "posts"} · ${formatPercent(group.engagementRate)} rate`, highlight: index === 0 && insights.platforms.length > 1 && group.engagementPerPost !== undefined }))} />
    </div>

    <section className="space-y-3" aria-labelledby="top-posts">
      <h3 id="top-posts" className="text-lg font-semibold">Top posts</h3>
      {insights.topPosts.length === 0 ? <p className="rounded-xl border border-line bg-panel p-5 text-muted">Top posts appear once published posts have metrics.</p> :
        <div className="overflow-x-auto rounded-2xl border border-line bg-panel">
          <table className="w-full text-left">
            <thead className="bg-canvas text-sm text-secondary"><tr>
              <th scope="col" className="p-4">Post</th><th scope="col" className="p-4">Account</th><th scope="col" className="p-4">Published</th>
              <th scope="col" className="p-4 text-right">Views</th><th scope="col" className="p-4 text-right">Engagement</th><th scope="col" className="p-4 text-right">Rate</th>
            </tr></thead>
            <tbody className="divide-y divide-line">
              {insights.topPosts.map((post) => <tr key={post.targetId}>
                <th scope="row" className="max-w-xs p-4 font-medium"><Link href={`/analytics/${post.postId}`} prefetch={false} className="line-clamp-2 break-words text-ink underline-offset-2 hover:underline">{post.title || post.content || "Media post"}</Link></th>
                <td className="p-4 text-sm"><span className="block text-ink">{post.accountName}</span><span className="text-muted">{platformName(post.platform)}</span></td>
                <td className="p-4 text-sm tabular-nums text-muted">{dateLabel(post.publishedAt)}</td>
                <td className="p-4 text-right tabular-nums">{formatNumber(post.views)}</td>
                <td className="p-4 text-right tabular-nums">{formatNumber(post.engagement)}</td>
                <td className="p-4 text-right tabular-nums">{formatPercent(post.engagementRate)}</td>
              </tr>)}
            </tbody>
          </table>
        </div>}
    </section>
  </section>;
}
