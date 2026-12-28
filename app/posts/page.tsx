import { ActivityGate, PublishingActivityList, PublishingSchemaNotice } from "@/components/dashboard/publishing-activity";
import { getPublishingActivity } from "@/lib/publishing-activity";
import { PublishingChart, type ChartTotals } from "@/components/dashboard/publishing-chart";

export const dynamic = "force-dynamic";

export default async function PostsPage() {
  const posts = await getPublishingActivity("overview");
  const totals: ChartTotals | null = Array.isArray(posts)
    ? { published: 0, scheduled: 0, drafts: 0, platforms: {} }
    : null;
  if (totals && Array.isArray(posts)) {
    for (const post of posts) {
      if (post.status === "published" || post.status === "partially_failed") totals.published++;
      if (post.status === "scheduled") totals.scheduled++;
      if (post.status === "draft") totals.drafts++;
      for (const target of post.post_targets) {
        if (target.status !== "published" && target.status !== "failed") continue;
        const outcomes = totals.platforms[target.platform] ??= { published: 0, failed: 0 };
        if (target.status === "published") outcomes.published++;
        else outcomes.failed++;
      }
    }
  }
  return <div className="space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-2xl font-semibold tracking-tight">Posts</h1>
        <p className="mt-1 text-sm text-muted">See what you’ve drafted, scheduled and published across your projects.</p></div>
    </header>
    <PublishingChart live={totals} />
    <section aria-label="Recent posts" className="space-y-3">
      <h2 className="text-base font-semibold">Recent posts</h2>
      {posts === "missing-post-title" ? <PublishingSchemaNotice /> : posts ? <PublishingActivityList posts={posts} /> : <ActivityGate />}
    </section>
  </div>;
}
