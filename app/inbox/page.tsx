import type { Metadata } from "next";
import { InboxView } from "@/components/inbox/inbox-view";
import { samplePublishing } from "@/lib/demo/mode";
import { inboxAccounts, inboxConnector, inboxVideos } from "@/lib/inbox-data";
import { publishingEnabled } from "@/lib/security-policy";

export const metadata: Metadata = { title: "Inbox" };
export const dynamic = "force-dynamic";
/** Approving with "Post now" publishes to Instagram and Facebook inside the request, which can take a while for reels. */
export const maxDuration = 300;

export default async function InboxPage() {
  const [videos, accounts, connector] = await Promise.all([inboxVideos(), inboxAccounts(), inboxConnector()]);
  return <InboxView videos={videos} accounts={accounts} demo={samplePublishing()} publishing={publishingEnabled()} connector={connector} />;
}
