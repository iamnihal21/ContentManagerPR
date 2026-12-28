import { APP_NAME } from "@/lib/brand";
import { PageHeader } from "@/components/ui/page-header";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ActivityGate } from "@/components/dashboard/publishing-activity";
import { getAccountPerformance } from "@/lib/account-performance";
import type { AccountPerformance } from "@/lib/account-ranking";
import { platformName } from "@/lib/analytics-providers";

export const dynamic = "force-dynamic";
export const metadata = { title: "Account performance" };

function Leaderboard({ title, accounts, showPlatform = false }: { title: string; accounts: AccountPerformance[]; showPlatform?: boolean }) {
  return <section className="space-y-3">
    <h2 className="section-title">{title}</h2>
    <div className="overflow-x-auto rounded-2xl border border-line bg-panel">
      <table className="w-full text-left">
        <thead className="border-b border-line text-sm text-muted"><tr>
          <th scope="col" className="p-4">Rank</th><th scope="col" className="p-4">Account</th>
          <th scope="col" className="p-4">Posts</th><th scope="col" className="p-4">Views</th>
          <th scope="col" className="p-4">Engagement</th><th scope="col" className="p-4">Engagement per post</th>
        </tr></thead>
        <tbody>
          {accounts.map((account, index) => <tr key={account.accountId} className={index === 0 ? "bg-brand-50" : "border-t border-line"}>
            <td className="p-4">{index === 0 ? "Top" : index + 1}</td>
            <th scope="row" className="p-4 font-medium">
              <span className="block break-words text-ink">{account.name}</span>
              <span className="text-sm font-normal text-muted">{[showPlatform && platformName(account.platform), account.username && `@${account.username}`].filter(Boolean).join(" · ")}</span>
            </th>
            <td className="p-4">{account.posts}{account.measuredPosts < account.posts && <span className="block text-sm text-muted">{account.measuredPosts} measured</span>}</td>
            <td className="p-4">{account.measuredPosts ? account.views.toLocaleString("en") : "—"}</td>
            <td className="p-4">{account.engagementPerPost === undefined ? "—" : account.engagement.toLocaleString("en")}</td>
            <td className="p-4">{account.engagementPerPost === undefined ? "—" : account.engagementPerPost.toLocaleString("en", { maximumFractionDigits: 1 })}</td>
          </tr>)}
        </tbody>
      </table>
    </div>
  </section>;
}

export default async function AccountPerformancePage() {
  const accounts = await getAccountPerformance();
  const platforms = Array.isArray(accounts) ? [...new Set(accounts.map(({ platform }) => platform))].sort() : [];
  return <div className="space-y-6">
    <Link href="/analytics" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-300 hover:underline"><ArrowLeft className="size-4" aria-hidden /> Analytics</Link>
    <PageHeader title="Top accounts" description="Ranked by views over the last 30 days." />
    {accounts === null ? <ActivityGate />
      : accounts === "missing-metrics" ? <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-amber-950">Apply <code className="break-all">202612070001_target_metrics.sql</code> in your Supabase SQL Editor, then reload this page.</p>
      : accounts.length === 0 ? <p className="rounded-xl border border-line bg-panel p-5">Publish a post in {APP_NAME} to start ranking your accounts.</p>
      : <>
        <Leaderboard title="All platforms" accounts={accounts} showPlatform />
        {platforms.map((platform) => <Leaderboard key={platform} title={platformName(platform)} accounts={accounts.filter((account) => account.platform === platform)} />)}
      </>}
  </div>;
}
