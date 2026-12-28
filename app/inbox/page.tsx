import type { Metadata } from "next";
import { InboxView } from "@/components/inbox/inbox-view";
import { samplePublishing } from "@/lib/demo/mode";
import { inboxAccounts, inboxVideos } from "@/lib/inbox";

export const metadata: Metadata = { title: "Inbox" };
export const dynamic = "force-dynamic";

export default async function InboxPage() {
  const [videos, accounts] = await Promise.all([inboxVideos(), inboxAccounts()]);
  return <InboxView videos={videos} accounts={accounts} demo={samplePublishing()} />;
}
