import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { CancelPostButton } from "@/components/dashboard/cancel-post-button";
import { ActivityGate, PlatformDots, PublishingSchemaNotice } from "@/components/dashboard/publishing-activity";
import { PageHeader } from "@/components/ui/page-header";
import { istClock, istDay } from "@/lib/chart";
import { getPublishingActivity, type PublishingActivity } from "@/lib/publishing-activity";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Calendar" };

const day = 86_400_000;
const label = (date: Date, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { ...options, timeZone: "UTC" }).format(date);

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const offset = Math.max(-52, Math.min(52, Number.parseInt((await searchParams).week ?? "0", 10) || 0));
  const [overview, queue] = await Promise.all([getPublishingActivity("overview"), getPublishingActivity("calendar")]);
  if (overview === "missing-post-title" || queue === "missing-post-title") return <><PageHeader title="Calendar" /><PublishingSchemaNotice /></>;
  if (overview === null || queue === null) return <><PageHeader title="Calendar" /><ActivityGate /></>;

  const posts = [...new Map([...overview, ...queue].map((post) => [post.id, post])).values()];
  // Monday of the chosen week, as a calendar date in IST.
  const today = new Date(`${istDay(new Date().toISOString())}T00:00:00Z`);
  const monday = new Date(today.getTime() - ((today.getUTCDay() + 6) % 7) * day + offset * 7 * day);
  const days = Array.from({ length: 7 }, (_, index) => new Date(monday.getTime() + index * day));
  const timeOf = (post: PublishingActivity) => post.published_at ?? post.scheduled_for;
  const byDay = (date: Date) => posts.filter((post) => timeOf(post) && post.status !== "cancelled" && istDay(timeOf(post)!) === date.toISOString().slice(0, 10)).sort((a, b) => timeOf(a)!.localeCompare(timeOf(b)!));
  const drafts = posts.filter((post) => post.status === "draft" && !post.scheduled_for);
  const title = offset === 0 ? "This week" : offset === -1 ? "Last week" : offset === 1 ? "Next week" : `Week of ${label(monday, { day: "numeric", month: "short" })}`;

  return <>
    <PageHeader title={title} description={`${label(days[0], { day: "numeric", month: "short" })} to ${label(days[6], { day: "numeric", month: "short", year: "numeric" })}. Everything scheduled and posted, in IST.`}>
      <nav className="flex flex-wrap gap-2" aria-label="Weeks">
        <Link className="chip" href={`/calendar?week=${offset - 1}`} aria-label="Previous week"><ChevronLeft className="size-4" aria-hidden />Previous</Link>
        <Link className="chip" href="/calendar" aria-current={offset === 0 ? "page" : undefined}>This week</Link>
        <Link className="chip" href={`/calendar?week=${offset + 1}`} aria-label="Next week">Next<ChevronRight className="size-4" aria-hidden /></Link>
      </nav>
    </PageHeader>
    <div className="grid gap-2.5 lg:grid-cols-7">
      {days.map((date) => {
        const events = byDay(date), isToday = date.getTime() === today.getTime();
        return <section key={date.toISOString()} aria-label={label(date, { weekday: "long", day: "numeric", month: "long" })}
          className={`grid content-start gap-2 rounded-[14px] p-2.5 lg:min-h-[260px] ${isToday ? "bg-brand-50 shadow-[inset_0_0_0_2px_var(--color-em)]" : "bg-raised"}`}>
          <h2 className="flex justify-between text-sm font-bold">{label(date, { weekday: "short" })}<span className="font-medium text-muted">{label(date, { day: "numeric", month: "short" })}</span></h2>
          {events.length ? events.map((post) => {
            const failed = post.post_targets.filter((target) => target.status === "failed").length;
            return <article key={post.id} className="grid gap-1.5 rounded-[10px] border border-line bg-canvas p-2 text-[13px] leading-snug">
              <span className="text-muted">{istClock(timeOf(post)!)}{post.published_at ? failed ? ` · ${failed} failed` : " · posted" : post.status === "publishing" ? " · posting" : ""}</span>
              <b className="text-sm">{post.title || post.content || "Media post"}</b>
              <div className="flex flex-wrap items-center justify-between gap-1"><PlatformDots post={post} />{post.status === "scheduled" && <CancelPostButton id={post.id} />}</div>
            </article>;
          }) : <p className="text-[13px] text-muted">Nothing planned</p>}
        </section>;
      })}
    </div>
    {drafts.length > 0 && <section className="mt-6">
      <h2 className="section-title mb-2.5">Drafts with no time yet</h2>
      <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{drafts.map((post) => <li key={post.id} className="card !p-3"><b className="block text-[15px]">{post.title || post.content || "Media post"}</b><div className="mt-1.5"><PlatformDots post={post} /></div></li>)}</ul>
    </section>}
  </>;
}
