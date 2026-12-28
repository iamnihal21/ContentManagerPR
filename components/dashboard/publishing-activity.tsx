import Link from "next/link";
import { CancelPostButton } from "@/components/dashboard/cancel-post-button";
import { PlatformMark, platformLabel } from "@/components/ui/platform-mark";
import { istClock, istTime } from "@/lib/chart";
import type { PublishingActivity } from "@/lib/publishing-activity";

export function ActivityGate() {
  return <div className="card px-5 py-10 text-center"><h2 className="section-title">Sign in to see your workspace</h2><p className="mt-1.5 text-muted">Your posts, accounts and numbers appear once you are signed in.</p><Link className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-ink px-[18px] font-semibold text-page" href="/login">Sign in</Link></div>;
}

export function PublishingSchemaNotice() {
  return (
    <div role="status" className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-950">
      <p className="font-semibold">Publishing database update needed</p>
      <p className="mt-2">In your Supabase SQL Editor, apply <code className="break-all">202611190002_youtube_uploads.sql</code>,
        then run <code className="break-all">202611270001_media_scheduling.sql</code> to finish updating the publishing schema. Reload this page when both are applied.</p>
    </div>
  );
}

const when = (post: PublishingActivity) => post.published_at ?? post.scheduled_for ?? post.created_at;

/** Status in words, with the failed platforms named. */
export function PostStatus({ post }: { post: PublishingActivity }) {
  const failed = [...new Set(post.post_targets.filter((target) => target.status === "failed").map((target) => platformLabel(target.platform)))];
  if (post.status === "scheduled") return <span className="pill">Scheduled</span>;
  if (post.status === "publishing") return <span className="pill">Posting now</span>;
  if (post.status === "draft") return <span className="pill">Draft</span>;
  if (post.status === "cancelled") return <span className="pill">Cancelled</span>;
  if (failed.length) return <span className="pill pill-bad">{post.status === "failed" ? "Failed" : `${failed.join(", ")} failed`}</span>;
  return <span className="pill pill-ok">Posted</span>;
}

/** Each platform once; a red dot marks one that failed and a faded mark one that has not gone out yet. */
export function PlatformDots({ post }: { post: PublishingActivity }) {
  const platforms = [...new Set(post.post_targets.map((target) => target.platform))];
  return <span className="flex flex-wrap gap-1">{platforms.map((platform) => {
    const targets = post.post_targets.filter((target) => target.platform === platform);
    const failed = targets.some((target) => target.status === "failed"), waiting = targets.every((target) => target.status !== "published" && target.status !== "failed");
    return <span key={platform} className={`relative ${waiting ? "opacity-35" : ""}`}><PlatformMark platform={platform} />
      {failed && <span className="absolute -right-[3px] -top-[3px] size-[9px] rounded-full border-2 border-canvas bg-rose-600" aria-label="failed" />}</span>;
  })}</span>;
}

export function PublishingActivityList({ posts, views, empty }: { posts: PublishingActivity[]; views?: Map<string, { views: number }>; empty: string }) {
  if (!posts.length) return <div className="card px-5 py-10 text-center text-muted"><p>{empty}</p>
    <Link href="/inbox" className="mt-2 inline-block font-semibold text-brand-300 underline">Open the inbox</Link></div>;

  return <div className="table-wrap px-2 py-1">
    <table className="data-table stack min-w-[760px]">
      <thead><tr><th scope="col">Video</th><th scope="col">When</th><th scope="col">Platforms</th><th scope="col" className="num">Views</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
      <tbody>
        {posts.map((post) => {
          const time = when(post), project = post.projects as unknown as { name: string } | null;
          const errors = post.post_targets.filter((target) => target.error_message), count = views?.get(post.id)?.views;
          return <tr key={post.id}>
            <th scope="row" data-label="Video" className="max-w-sm">
              <b className="line-clamp-2 break-words text-ink">{post.title || post.content || "Media post"}</b>
              {project?.name && <span className="text-[13px] text-muted">{project.name}</span>}
              {errors.map((target) => <span key={target.id} className="mt-1 block break-words text-[13px] text-rose-700">{target.social_accounts && "display_name" in target.social_accounts ? `${target.social_accounts.display_name} on ` : ""}{platformLabel(target.platform)}: {target.error_message}</span>)}
            </th>
            <td data-label="When" className="whitespace-nowrap"><time dateTime={time}>{istTime(time).replace(/, [^,]+$/, "")}</time><span className="block text-[13px] text-muted">{istClock(time)}</span></td>
            <td data-label="Platforms"><PlatformDots post={post} /></td>
            <td data-label="Views" className="num">{count === undefined ? <span className="text-faint">·</span> : count.toLocaleString("en-IN")}</td>
            <td data-label="Status"><PostStatus post={post} /></td>
            <td className="whitespace-nowrap text-right">
              {(post.status === "published" || post.status === "partially_failed") && <Link href={`/analytics/${post.id}`} prefetch={false} className="text-sm font-semibold text-brand-300 hover:underline">Results</Link>}
              {post.status === "scheduled" && <CancelPostButton id={post.id} />}
            </td>
          </tr>;
        })}
      </tbody>
    </table>
  </div>;
}
