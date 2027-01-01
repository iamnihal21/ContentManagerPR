"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getErrorMessage } from "@/lib/errors";
import { postInputSchema } from "@/lib/post-schema";
import { createPost, getComposerProjects } from "@/lib/posts";
import { publishingEnabled } from "@/lib/security-policy";
import { assertWorkspaceWriter } from "@/lib/social/connections";
import { finishDelivery, startUpload, studioOwner, StudioError, type UploadTarget } from "@/lib/studio/delivery";
import { changeNotesSchema, parseDelivery, uploadSizesSchema, type UploadSizes } from "@/lib/studio/schema";
import { hashConnectorKey, newConnectorKey } from "@/lib/studio/token";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const postsSchema = z.object({
  instagram: z.string().trim().min(1, "Write the Instagram and Facebook caption.").max(2200, "The Instagram caption must be at most 2,200 characters."),
  youtube: z.object({ title: z.string().trim().max(100), description: z.string().trim().max(5000) }),
  linkedin: z.string().max(3000), x: z.string().max(280), threads: z.string().max(500),
});

const approveSchema = z.object({
  videoId: z.uuid(),
  posts: postsSchema,
  /** Instagram, Facebook and LinkedIn accounts. YouTube is uploaded by the browser first and reported in youtubePostIds. */
  accountIds: z.array(z.uuid()).max(50),
  youtubePostIds: z.array(z.uuid()).max(10).default([]),
  at: z.iso.datetime().optional(),
});

async function writer() {
  const owner = await studioOwner();
  if (!owner) throw new Error("Sign in first.");
  await assertWorkspaceWriter(owner.user.id, owner.workspaceId);
  return owner;
}

async function waitingVideo(workspaceId: string, videoId: string) {
  const { data, error } = await createSupabaseAdminClient().from("studio_videos").select("id,video_path,status")
    .eq("id", videoId).eq("workspace_id", workspaceId).maybeSingle();
  if (error) throw error;
  if (!data || data.status !== "waiting") throw new Error("This video is no longer waiting in the Inbox.");
  return data as { id: string; video_path: string; status: string };
}

function refresh() {
  revalidatePath("/inbox");
  revalidatePath("/", "layout");
}

const friendly = (error: unknown, fallback: string) => {
  const message = getErrorMessage(error);
  return /^(Sign in|You do not have permission|This video|Publishing is paused|Every selected account|The same account|Instagram|instagram|facebook|linkedin|LinkedIn|Choose a time|Write the|The Instagram)/.test(message) ? message : fallback;
};

export type ApproveResult = { error?: string; posted?: number; scheduled?: number; drafts?: number; failed?: string[] };

/**
 * Approves a video: copies it to the post media store and creates one post per project for its Instagram and
 * Facebook accounts. With publishing paused, the posts are saved as drafts and nothing goes out.
 */
export async function approveVideo(input: z.input<typeof approveSchema>): Promise<ApproveResult> {
  const parsed = approveSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the post text and accounts." };
  const { videoId, posts, accountIds, youtubePostIds, at } = parsed.data;
  if (at && Date.parse(at) <= Date.now() + 60_000) return { error: "Choose a time in the future." };
  try {
    const { user, workspaceId } = await writer();
    const video = await waitingVideo(workspaceId, videoId);
    const admin = createSupabaseAdminClient();
    const projects = await getComposerProjects(user);
    // One post per project and text: Instagram and Facebook share the caption, LinkedIn has its own text.
    const groups = new Map<string, { projectId: string; text: "instagram" | "linkedin"; accountIds: string[] }>();
    for (const accountId of new Set(accountIds)) {
      const project = projects.find((entry) => entry.accounts.some((account) => account.id === accountId && ["instagram", "facebook", "linkedin"].includes(account.platform)));
      if (!project) return { error: "Every selected account must be an Instagram, Facebook or LinkedIn account in one of your projects." };
      const linkedin = project.accounts.find((account) => account.id === accountId)?.platform === "linkedin";
      const text = linkedin ? "linkedin" as const : "instagram" as const;
      if (text === "linkedin" && !posts.linkedin.trim()) return { error: "Write the LinkedIn post text, or turn off the LinkedIn accounts." };
      const key = `${project.id}:${text}`;
      const group = groups.get(key) ?? { projectId: project.id, text, accountIds: [] };
      group.accountIds.push(accountId);
      groups.set(key, group);
    }
    if (!groups.size && !youtubePostIds.length) return { error: "Choose at least one account." };

    const live = publishingEnabled();
    const action = !live ? "draft" : at ? "schedule" : "publish";
    const result: ApproveResult = { posted: 0, scheduled: 0, drafts: 0, failed: [] };
    const postIds: string[] = [...youtubePostIds];
    if (groups.size) {
      // Instagram and Facebook fetch the original film straight from video storage (B2); the portal sends it to LinkedIn.
      for (const { projectId, text, accountIds: socialAccountIds } of groups.values()) {
        const post = postInputSchema.parse({ projectId, content: posts[text].trim(), socialAccountIds, action, scheduledFor: action === "schedule" ? at : undefined });
        const created = await createPost(user, post, video.id);
        postIds.push(created.postId);
        if (created.status === "draft") result.drafts! += socialAccountIds.length;
        else if (created.status === "scheduled") result.scheduled! += socialAccountIds.length;
        else for (const target of created.results) { if (target.ok) result.posted!++; else result.failed!.push(target.error ?? "Unknown error"); }
      }
    }
    result.posted! += youtubePostIds.length && !at ? youtubePostIds.length : 0;
    result.scheduled! += youtubePostIds.length && at ? youtubePostIds.length : 0;

    const now = new Date().toISOString();
    const { error } = await admin.from("studio_videos").update({ status: "approved", posts, post_ids: postIds, reviewed_by: user.id, reviewed_at: now })
      .eq("id", video.id).eq("status", "waiting");
    if (error) throw error;
    refresh();
    revalidatePath("/posts");
    revalidatePath("/calendar");
    return result;
  } catch (error) {
    console.error("Approving a studio video failed", getErrorMessage(error));
    return { error: friendly(error, "The video could not be approved. Try again.") };
  }
}

/** Takes the video out of the Inbox with the owner's notes. Claude reads them through the connector when the owner writes "fix" in its chat. */
export async function requestChanges(videoId: string, notes: string): Promise<{ error?: string }> {
  const parsed = changeNotesSchema.safeParse(notes);
  if (!z.uuid().safeParse(videoId).success) return { error: "Video not found." };
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  try {
    const { user, workspaceId } = await writer();
    const video = await waitingVideo(workspaceId, videoId);
    const { error } = await createSupabaseAdminClient().from("studio_videos").update({ status: "changes", review_note: parsed.data, reviewed_by: user.id, reviewed_at: new Date().toISOString() })
      .eq("id", video.id).eq("status", "waiting");
    if (error) throw error;
    refresh();
    return {};
  } catch (error) {
    console.error("Requesting changes failed", getErrorMessage(error));
    return { error: friendly(error, "The changes could not be sent. Try again.") };
  }
}

export async function rejectVideo(videoId: string): Promise<{ error?: string }> {
  if (!z.uuid().safeParse(videoId).success) return { error: "Video not found." };
  try {
    const { user, workspaceId } = await writer();
    const video = await waitingVideo(workspaceId, videoId);
    const { error } = await createSupabaseAdminClient().from("studio_videos").update({ status: "rejected", reviewed_by: user.id, reviewed_at: new Date().toISOString() })
      .eq("id", video.id).eq("status", "waiting");
    if (error) throw error;
    refresh();
    return {};
  } catch (error) {
    console.error("Rejecting a studio video failed", getErrorMessage(error));
    return { error: friendly(error, "The video could not be rejected. Try again.") };
  }
}

/** Step 1 of "Add a video from Claude": one-time links for the browser to put the files straight into storage. */
export async function startInboxUpload(sizes: UploadSizes): Promise<{ error?: string; uploadId?: string; targets?: UploadTarget[] }> {
  const parsed = uploadSizesSchema.safeParse(sizes);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the files." };
  try {
    const { workspaceId } = await writer();
    return await startUpload(workspaceId, parsed.data);
  } catch (error) {
    console.error("Starting an Inbox upload failed", getErrorMessage(error));
    return { error: error instanceof StudioError ? error.message : friendly(error, "The upload could not start. Try again.") };
  }
}

/** Step 2: the files are in storage; read Claude's delivery.json and put the video in the Inbox. */
export async function finishInboxUpload(uploadId: string, deliveryText: string): Promise<{ error?: string; title?: string }> {
  let json: unknown;
  try { json = JSON.parse(deliveryText); } catch { return { error: "That is not Claude's delivery.json. Choose the delivery.json file, or paste its whole text." }; }
  const parsed = parseDelivery(json);
  if ("error" in parsed) return { error: `delivery.json does not fit: ${parsed.error}` };
  try {
    const { workspaceId } = await writer();
    await finishDelivery(workspaceId, uploadId, parsed.delivery, "upload");
    refresh();
    return { title: parsed.delivery.title };
  } catch (error) {
    console.error("Finishing an Inbox upload failed", getErrorMessage(error));
    return { error: error instanceof StudioError ? error.message : friendly(error, "The video could not be added. Try again.") };
  }
}

/** A new claude.ai connector key, shown once. Making a new one cuts off the old address. */
export async function createConnectorKey(): Promise<{ error?: string; key?: string }> {
  try {
    const { user, workspaceId } = await writer();
    const key = newConnectorKey();
    const { error } = await createSupabaseAdminClient().from("studio_connectors").upsert(
      { workspace_id: workspaceId, token_hash: hashConnectorKey(key), created_by: user.id, created_at: new Date().toISOString(), last_used_at: null },
      { onConflict: "workspace_id" },
    );
    if (error) throw error;
    revalidatePath("/inbox");
    return { key };
  } catch (error) {
    console.error("Creating the connector key failed", getErrorMessage(error));
    return { error: friendly(error, "The connector address could not be made. Check that the studio migrations are applied.") };
  }
}

export async function disconnectConnector(): Promise<{ error?: string }> {
  try {
    const { workspaceId } = await writer();
    const { error } = await createSupabaseAdminClient().from("studio_connectors").delete().eq("workspace_id", workspaceId);
    if (error) throw error;
    revalidatePath("/inbox");
    return {};
  } catch (error) {
    console.error("Disconnecting the connector failed", getErrorMessage(error));
    return { error: friendly(error, "The connector could not be disconnected. Try again.") };
  }
}
