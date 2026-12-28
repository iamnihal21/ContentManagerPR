import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ActivityGate } from "@/components/dashboard/publishing-activity";
import { platformName, type PostMetrics } from "@/lib/analytics-providers";
import { getPostAnalytics } from "@/lib/post-analytics";

export const dynamic = "force-dynamic";
export const metadata = { title: "Post analysis" };
export const maxDuration = 60;

const fields: [keyof PostMetrics, string][] = [
  ["views", "Views"], ["impressions", "Impressions"], ["reach", "Reach"],
  ["reactions", "Likes or reactions"], ["comments", "Comments or replies"], ["shares", "Shares or reposts"],
];

export default async function PostAnalyticsPage({ params }: { params: Promise<{ postId: string }> }) {
  const { postId } = await params;
  if (!z.uuid().safeParse(postId).success) notFound();
  const post = await getPostAnalytics(postId);
  if (post === "sign-in") return <ActivityGate />;
  if (!post) notFound();

  return (
    <div className="space-y-6">
      <Link href="/analytics" className="text-sm font-medium text-muted hover:text-ink">← All post analytics</Link>
      <header className="space-y-1">
        <h1 className="line-clamp-3 break-words text-2xl font-semibold tracking-tight">{post.title || post.content || "Media post"}</h1>
        {post.publishedAt && <p className="text-sm text-muted">Published <time dateTime={post.publishedAt}>{new Date(post.publishedAt).toISOString().slice(0, 10)}</time></p>}
        <p className="text-sm text-muted">Counts come from each platform. A dash means the platform did not return that metric.</p>
      </header>
      <div className="table-wrap">
        <table className="data-table min-w-[900px]">
          <thead><tr><th scope="col">Account</th><th scope="col">Status</th>{fields.map(([field, label]) => <th key={field} scope="col" className="num">{label}</th>)}</tr></thead>
          <tbody>
            {post.destinations.map((destination) => (
              <tr key={destination.id}>
                <th scope="row" className="max-w-xs">
                  <p className="break-words font-medium text-ink">{destination.accountName}</p>
                  <p className="text-xs text-muted">{platformName(destination.platform)}</p>
                  {destination.note && <p className="mt-1 text-xs text-muted">{destination.note}</p>}
                </th>
                <td><span className="badge">{destination.status}</span></td>
                {fields.map(([field]) => {
                  const value = destination.metrics[field];
                  return <td key={field} className="num font-medium">{value === undefined ? <span className="text-faint">—</span> : value.toLocaleString("en")}</td>;
                })}
              </tr>
            ))}
            {post.destinations.length === 0 && <tr><td colSpan={fields.length + 2} className="py-10 text-center text-muted">This post has no recorded destinations.</td></tr>}
          </tbody>
        </table>
      </div>
      <section className="space-y-3" aria-labelledby="history-heading">
        <div><h2 id="history-heading" className="text-base font-semibold">Views by day</h2>
          <p className="mt-1 text-sm text-muted">Total views across all destinations, saved at 9:00 AM and 11:30 PM IST and each time this page opens.</p></div>
        <div className="table-wrap">
          <table className="data-table min-w-[420px]">
            <thead><tr><th scope="col">Date (IST)</th><th scope="col" className="num">Views</th><th scope="col" className="num">Change</th></tr></thead>
            <tbody>
              {post.history.map((row, index) => {
                const previous = post.history[index + 1]?.views;
                const change = previous === undefined ? null : row.views - previous;
                return <tr key={row.day}>
                  <th scope="row" className="font-medium">{row.day}</th>
                  <td className="num">{row.views.toLocaleString("en")}</td>
                  <td className={`num ${change && change > 0 ? "text-emerald-700" : "text-muted"}`}>{change === null ? "—" : `${change > 0 ? "+" : ""}${change.toLocaleString("en")}`}</td>
                </tr>;
              })}
              {post.history.length === 0 && <tr><td colSpan={3} className="py-8 text-center text-muted">No views saved yet. History starts once the platform returns a view count.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
