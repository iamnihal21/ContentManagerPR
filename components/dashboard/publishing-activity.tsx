import Link from "next/link";
import { CancelPostButton } from "@/components/dashboard/cancel-post-button";
import type { PublishingActivity } from "@/lib/publishing-activity";

export function ActivityGate() {
  return <p className="rounded-xl border border-line bg-panel p-5">Sign in to see your workspace. <Link className="font-semibold text-brand-300 underline" href="/login">Sign in</Link></p>;
}

export function PublishingSchemaNotice() {
  return (
    <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-amber-950">
      <p className="font-semibold">Publishing database update needed</p>
      <p className="mt-2">In your Supabase SQL Editor, apply <code className="break-all">202611190002_youtube_uploads.sql</code>,
        then run <code className="break-all">202611270001_media_scheduling.sql</code> to finish updating the publishing schema. Reload this page when both are applied.</p>
    </div>
  );
}

export function PublishingActivityList({ posts, calendar = false }: { posts: PublishingActivity[]; calendar?: boolean }) {
  if (!posts.length) return <div className="rounded-xl border border-dashed border-line-strong p-8 text-center">
    <p>{calendar ? "No posts on your calendar yet." : "No posts in your workspace yet."}</p>
    <Link href="/create" className="mt-2 inline-block font-semibold text-brand-300 underline">Create a post</Link>
  </div>;

  return <div className="table-wrap">
    <table className="data-table min-w-[860px]">
      <thead><tr><th scope="col">Post</th><th scope="col">Project</th><th scope="col">{calendar ? "Scheduled / created" : "Date"} (UTC)</th><th scope="col">Destinations</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
      <tbody>
        {posts.map((post) => {
          const time = post.published_at ?? post.scheduled_for ?? post.created_at;
          const project = post.projects as unknown as { name: string } | null;
          const errors = post.post_targets.filter((target) => target.error_message);
          return <tr key={post.id}>
            <th scope="row" className="max-w-xs">
              <p className="line-clamp-2 break-words font-medium text-ink">{post.title || post.content || "Media post"}</p>
              {errors.map((target, index) => <p key={index} className="mt-1 break-words text-xs text-rose-700">{target.platform}: {target.error_message}</p>)}
            </th>
            <td className="text-muted">{project?.name ?? "—"}</td>
            <td className="whitespace-nowrap text-muted"><time dateTime={time}>{new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(new Date(time))}</time></td>
            <td><div className="flex flex-wrap gap-1">{post.post_targets.map((target, index) => <span key={index} className={`badge ${target.status === "failed" ? "bg-rose-50 text-rose-700" : ""}`}>{target.platform} · {target.status}</span>)}</div></td>
            <td><span className="badge bg-brand-50 text-brand-300">{post.status.replaceAll("_", " ")}</span></td>
            <td className="whitespace-nowrap text-right">
              {!calendar && (post.status === "published" || post.status === "partially_failed") &&
                <Link href={`/analytics/${post.id}`} prefetch={false} className="text-sm font-medium text-brand-300 hover:underline">Analytics</Link>}
              {calendar && post.status === "scheduled" && <CancelPostButton id={post.id} />}
            </td>
          </tr>;
        })}
      </tbody>
    </table>
  </div>;
}
