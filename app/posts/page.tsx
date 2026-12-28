import type { Metadata } from "next";
import Link from "next/link";
import { ActivityGate, PublishingActivityList, PublishingSchemaNotice } from "@/components/dashboard/publishing-activity";
import { PageHeader } from "@/components/ui/page-header";
import { getPostAnalyticsList } from "@/lib/post-analytics";
import { getPublishingActivity, type PublishingActivity } from "@/lib/publishing-activity";

export const metadata: Metadata = { title: "Posts" };
export const dynamic = "force-dynamic";

const filters: [key: string, label: string, test: (post: PublishingActivity) => boolean][] = [
  ["all", "All", () => true],
  ["scheduled", "Scheduled", (post) => post.status === "scheduled" || post.status === "publishing"],
  ["posted", "Posted", (post) => post.status === "published"],
  ["attention", "Needs attention", (post) => post.status === "partially_failed" || post.status === "failed"],
  ["drafts", "Drafts", (post) => post.status === "draft" || post.status === "cancelled"],
];

export default async function PostsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show } = await searchParams;
  const [posts, library] = await Promise.all([getPublishingActivity("overview"), getPostAnalyticsList(1)]);
  const filter = filters.find(([key]) => key === show) ?? filters[0];
  const list = Array.isArray(posts) ? posts : [];
  const count = (test: (post: PublishingActivity) => boolean) => list.filter(test).length;
  const sorted = list.filter(filter[2]).sort((a, b) => (b.published_at ?? b.scheduled_for ?? b.created_at).localeCompare(a.published_at ?? a.scheduled_for ?? a.created_at));

  return <>
    <PageHeader title="Posts" description="Every video and where it went. Times are in IST.">
      {Array.isArray(posts) && <nav className="flex flex-wrap gap-2" aria-label="Show">
        {filters.filter(([key, , test]) => key === "all" || count(test) > 0).map(([key, label, test]) =>
          <Link key={key} href={key === "all" ? "/posts" : `/posts?show=${key}`} className="chip" aria-current={filter[0] === key ? "page" : undefined}>{label}{key !== "all" && <span className="opacity-70">{count(test)}</span>}</Link>)}
      </nav>}
    </PageHeader>
    {posts === "missing-post-title" ? <PublishingSchemaNotice /> : posts === null ? <ActivityGate />
      : <PublishingActivityList posts={sorted} views={library?.views} empty={filter[0] === "all" ? "No posts yet. Approve a video in the inbox and it shows up here." : `No ${filter[1].toLowerCase()} posts.`} />}
  </>;
}
