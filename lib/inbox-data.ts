import { demoAccountDetails } from "@/lib/demo/portal";
import { demoInbox } from "@/lib/demo/inbox";
import { samplePublishing } from "@/lib/demo/mode";
import type { ClaudeConnector, InboxAccount, InboxVideo } from "@/lib/inbox";
import { getComposerProjects } from "@/lib/posts";
import type { StudioClaim, StudioPosts } from "@/lib/studio/schema";
import { connectorStatus, studioOwner } from "@/lib/studio/delivery";
import { signedLink, storageHost, storageReady } from "@/lib/studio/storage";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

type VideoRow = {
  id: string; title: string; look: number | null; seconds: number | string | null; score: number | null; screens: number | null; longest: number | string | null;
  voice_takes: number | null; brand: "ps" | "pc"; video_path: string; clean_path: string | null; poster_path: string | null; size_bytes: number | null;
  confirm: string[]; claims: StudioClaim[]; posts: StudioPosts; created_at: string;
};

const arrivedFormat = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export function toInboxVideo(row: VideoRow, urls: Map<string, string>): InboxVideo {
  return {
    id: row.id, title: row.title, look: row.look ?? 0, seconds: Math.round(Number(row.seconds ?? 0)), score: row.score ?? 0,
    screens: row.screens ?? 0, longest: Number(row.longest ?? 0), voiceTakes: row.voice_takes ?? 0, brand: row.brand,
    arrived: arrivedFormat.format(new Date(row.created_at)), sizeBytes: row.size_bytes ?? undefined,
    videoUrl: urls.get(row.video_path), posterUrl: row.poster_path ? urls.get(row.poster_path) : undefined, cleanUrl: row.clean_path ? urls.get(row.clean_path) : undefined,
    confirm: row.confirm ?? [],
    claims: (row.claims ?? []).map((claim) => [claim.fact, [claim.source, claim.date].filter(Boolean).join(", ")]),
    posts: { instagram: row.posts.instagram, youtube: row.posts.youtube, linkedin: row.posts.linkedin ?? "", x: row.posts.x ?? "", threads: row.posts.threads ?? "" },
  };
}

/** Videos from the studio waiting for approval, newest first. */
export async function inboxVideos(): Promise<InboxVideo[]> {
  if (samplePublishing()) return demoInbox;
  const owner = await studioOwner();
  if (!owner) return [];
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.from("studio_videos").select("*").eq("workspace_id", owner.workspaceId).eq("status", "waiting")
    .order("created_at", { ascending: false }).limit(20);
  // Before the studio migration is applied there is simply nothing waiting.
  if (error || !data?.length) return [];
  const rows = data as VideoRow[];
  // Links to the files in video storage (B2), good for 4 hours: the player streams the original file straight from there.
  const urls = new Map<string, string>();
  if (storageReady()) {
    for (const path of rows.flatMap((row) => [row.video_path, row.poster_path, row.clean_path])) if (path) urls.set(path, signedLink("GET", path, 4 * 60 * 60));
  }
  return rows.map((row) => toInboxVideo(row, urls));
}

export async function inboxCount() {
  if (samplePublishing()) return demoInbox.length;
  try {
    const owner = await studioOwner();
    if (!owner) return 0;
    const { count, error } = await createSupabaseAdminClient().from("studio_videos").select("id", { count: "exact", head: true })
      .eq("workspace_id", owner.workspaceId).eq("status", "waiting");
    return error ? 0 : count ?? 0;
  } catch {
    return 0;
  }
}

/** Accounts the Inbox can post to: those assigned to a project. A project named like PropCompare counts as that brand. */
export async function inboxAccounts(): Promise<InboxAccount[]> {
  if (samplePublishing()) {
    return demoAccountDetails.map((account) => ({ id: account.id, platform: account.platform, name: account.display_name, handle: account.handle, brand: account.brand, signedOut: Boolean(account.signedOut) }));
  }
  const owner = await studioOwner();
  if (!owner) return [];
  const projects = await getComposerProjects(owner.user);
  const seen = new Set<string>();
  const accounts = projects.flatMap((project) => project.accounts.filter((account) => !seen.has(account.id) && seen.add(account.id)).map((account) => ({
    id: account.id, platform: account.platform, name: account.displayName, handle: account.username ? `@${account.username.replace(/^@/, "")}` : "",
    brand: /compare/i.test(project.name) ? "pc" as const : "ps" as const, signedOut: false, projectId: project.id,
  })));
  if (!accounts.length) return accounts;
  const { data } = await createSupabaseAdminClient().from("social_accounts").select("id,social_connections!inner(status)").in("id", accounts.map((account) => account.id));
  const expired = new Set((data ?? []).filter((row) => (row.social_connections as unknown as { status: string }).status !== "active").map((row) => row.id as string));
  return accounts.map((account) => ({ ...account, signedOut: expired.has(account.id) }));
}

/** Whether the claude.ai connector is set up, for the Inbox. Null in the demo or when signed out. */
export async function inboxConnector(): Promise<ClaudeConnector | null> {
  if (samplePublishing()) return null;
  const owner = await studioOwner();
  if (!owner) return null;
  return { ...await connectorStatus(owner.workspaceId), storageHost: storageHost() };
}
