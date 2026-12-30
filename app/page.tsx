import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, ArrowDownRight } from "lucide-react";
import { ActivityGate } from "@/components/dashboard/publishing-activity";
import { LineChart } from "@/components/analytics/line-chart";
import { Poster } from "@/components/inbox/poster";
import { buttonClass } from "@/components/ui/button";
import { PlatformMark } from "@/components/ui/platform-mark";
import { accountSummary } from "@/lib/account-summary";
import { getAnalyticsInsights } from "@/lib/analytics-insights";
import { istTime, perDay } from "@/lib/chart";
import { inboxVideos } from "@/lib/inbox-data";
import { getDailyViews } from "@/lib/post-analytics";
import { getPublishingActivity } from "@/lib/publishing-activity";

export const metadata: Metadata = { title: "Home" };
export const dynamic = "force-dynamic";

const format = (value: number) => value.toLocaleString("en-IN");
const week = 7 * 86_400_000;

function compare(current: number | undefined, previous: number | undefined, points = false) {
  if (current === undefined || previous === undefined || (!points && previous === 0)) return null;
  const delta = points ? (current - previous) * 100 : (current - previous) / previous * 100;
  return { up: delta >= 0, text: `${delta >= 0 ? "+" : "−"}${Math.abs(delta).toFixed(points ? 1 : 0)}${points ? " points" : "%"} vs the week before` };
}

export default async function HomePage() {
  const [videos, posts, daily, performance, accounts] = await Promise.all([inboxVideos(), getPublishingActivity("overview"), getDailyViews(31), getAnalyticsInsights(7), accountSummary()]);
  if (posts === null) return <ActivityGate />;
  const list = Array.isArray(posts) ? posts : [];
  const now = Date.now();
  const scheduled = list.filter((post) => post.status === "scheduled" && post.scheduled_for).sort((a, b) => a.scheduled_for!.localeCompare(b.scheduled_for!));
  const postedIn = (from: number, to: number) => list.filter((post) => post.published_at && Date.parse(post.published_at) > from && Date.parse(post.published_at) <= to).length;
  const views = daily && daily.length > 14 ? { now: daily.at(-1)!.views - daily.at(-8)!.views, before: daily.at(-8)!.views - daily.at(-15)!.views } : null;
  const insights = performance && performance !== "missing-metrics" ? performance.insights : null;
  const summary = insights?.summary, previous = insights?.previous;

  const tiles = [
    { label: "Views, last 7 days", value: views ? format(views.now) : "—", change: compare(views?.now, views?.before) },
    { label: "Posts sent, last 7 days", value: format(postedIn(now - week, now)), change: compare(postedIn(now - week, now), postedIn(now - 2 * week, now - week)) },
    { label: "Likes, comments and shares", value: summary?.engagementPosts ? format(summary.engagement) : "—", change: compare(summary?.engagementPosts ? summary.engagement : undefined, previous?.engagementPosts ? previous.engagement : undefined) },
    { label: "Engagement rate", value: summary?.engagementRate === undefined ? "—" : `${(summary.engagementRate * 100).toFixed(1)}%`, change: compare(summary?.engagementRate, previous?.engagementRate, true) },
  ];

  return <>
    <section className="mb-4 grid items-center gap-7 overflow-hidden rounded-[20px] bg-em p-[clamp(22px,3vw,36px)] text-em-ink md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <div>
        <h1 className="page-title max-w-[14ch] !text-em-ink">{videos.length ? `${videos.length} ${videos.length === 1 ? "video is" : "videos are"} waiting for you` : "All caught up"}</h1>
        <p className="mt-3 max-w-[46ch] text-[#0d3b29]">Made in PropShort Studio on Claude. Check them once, and they go out to every account at the best time.</p>
        <div className="mt-[18px]"><Link href="/inbox" className={`${buttonClass("primary")} !border-em-ink !bg-em-ink !text-white hover:!bg-black`}>Open inbox</Link></div>
        <div className="mt-[22px] grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[["made by Claude today", videos.length, false], ["waiting for you", videos.length, true], ["scheduled", scheduled.length, false], ["posted this week", postedIn(now - week, now), false]].map(([label, value, me]) =>
            <div key={label as string} className={`rounded-xl p-3 ${me ? "bg-pk text-pk-ink" : "bg-em-ink text-[#e8f4ee]"}`}><b className="block text-[26px] leading-tight">{value as number}</b><span className={`text-[13px] ${me ? "text-[#7d2944]" : "text-[#a9c9b9]"}`}>{label as string}</span></div>)}
        </div>
      </div>
      {videos.length > 0 && <div className="hidden items-end justify-center gap-3.5 md:flex">
        {videos[1] && <Poster video={videos[1]} width={120} />}<Poster video={videos[0]} width={170} />
      </div>}
    </section>

    <section className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {tiles.map((tile) => <div key={tile.label} className="card">
        <p className="text-sm text-muted">{tile.label}</p>
        <p className="big-number mt-1">{tile.value}</p>
        {tile.change ? <p className={`mt-0.5 flex items-center gap-0.5 text-sm font-semibold ${tile.change.up ? "text-emerald-700" : "text-rose-700"}`}>{tile.change.up ? <ArrowUpRight className="size-4" aria-hidden /> : <ArrowDownRight className="size-4" aria-hidden />}{tile.change.text}</p>
          : <p className="mt-0.5 text-sm text-faint">No earlier week to compare</p>}
      </div>)}
    </section>

    <section className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <div className="card">
        <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="section-title">Views per day</h2><span className="text-[13px] text-muted">All accounts, last 30 days</span></div>
        {daily ? <LineChart points={perDay(daily)} label="Views per day over the last 30 days" /> : <p className="mt-4 rounded-xl bg-raised p-4 text-sm text-muted">Views history needs a database update: see Analytics.</p>}
      </div>
      <div className="card">
        <h2 className="section-title mb-2.5">Next up</h2>
        {scheduled.length ? <ul className="grid gap-2">{scheduled.slice(0, 4).map((post) => <li key={post.id} className="rounded-[14px] border border-line p-2.5">
          <b className="block text-[15px] leading-tight">{post.title || post.content || "Media post"}</b>
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2"><span className="text-[13px] text-muted">{istTime(post.scheduled_for!)}</span>
            <span className="flex flex-wrap gap-1">{[...new Set(post.post_targets.map((target) => target.platform))].map((platform) => <PlatformMark key={platform} platform={platform} />)}</span></div>
        </li>)}</ul> : <p className="rounded-xl bg-raised p-4 text-sm text-muted">Nothing scheduled. Approve a video in the inbox and it lands here.</p>}
        {accounts && <p className="mt-3 text-[13px] text-muted">{accounts.connected} {accounts.connected === 1 ? "account" : "accounts"} connected{accounts.needsSignIn > 0 && <> · <Link href="/accounts" className="font-semibold text-human underline">{accounts.needsSignIn} {accounts.needsSignIn === 1 ? "needs" : "need"} signing in again</Link></>}</p>}
      </div>
    </section>
  </>;
}
