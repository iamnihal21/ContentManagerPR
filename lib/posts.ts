import type { User } from "@supabase/supabase-js";
import { getErrorMessage } from "@/lib/errors";
import type { z } from "zod";
import { postInputSchema, postMediaKey, postMediaLimit, postMediaTypes } from "@/lib/post-schema";
import { publishSocialPost } from "@/lib/publishing/social";
import { publishLinkedInPost } from "@/lib/publishing/linkedin";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { assertWorkspaceWriter, ensureDefaultWorkspace, getWorkspaceRole, markConnectionExpired } from "@/lib/social/connections";
import { ProviderError } from "@/lib/provider-errors";
import { canWriteWorkspace, publishingEnabled } from "@/lib/security-policy";
import { decryptSecret } from "@/lib/social/crypto";
import { getValidInstagramToken } from "@/lib/instagram-tokens";
import { instagramLoginKind } from "@/lib/social/instagram";
import { socialPlatforms, type SocialPlatform } from "@/lib/social/providers";
import { objectInfo, signedLink } from "@/lib/studio/storage";

export type PostInput = z.infer<typeof postInputSchema>;
export type ComposerAccount = { id: string; platform: string; displayName: string; username: string | null };
export type ComposerProject = { id: string; name: string; color: string; accounts: ComposerAccount[] };

export async function getComposerProjects(user: User): Promise<ComposerProject[]> {
  const workspaceId = await ensureDefaultWorkspace(user);
  const admin = createSupabaseAdminClient();
  const { data: projects, error: projectError } = await admin.from("projects").select("id,name,color").eq("workspace_id", workspaceId).eq("status", "active").order("name");
  if (projectError) throw projectError;
  const projectIds = (projects ?? []).map((project) => project.id as string);
  if (!projectIds.length) return [];
  const { data: mappings, error: mappingError } = await admin.from("project_social_accounts").select("project_id,social_account_id,social_accounts(id,platform,display_name,username)").in("project_id", projectIds);
  if (mappingError) throw mappingError;

  return (projects ?? []).map((project) => ({
    id: project.id as string,
    name: project.name as string,
    color: project.color as string,
    accounts: (mappings ?? []).filter((mapping) => mapping.project_id === project.id).flatMap((mapping) => {
      const account = mapping.social_accounts as unknown as { id: string; platform: string; display_name: string; username: string | null } | null;
      return account && socialPlatforms.includes(account.platform as SocialPlatform) ? [{ id: account.id, platform: account.platform, displayName: account.display_name, username: account.username }] : [];
    }),
  }));
}

const textLimits: Record<string, number> = { facebook: 3000, instagram: 2200, linkedin: 3000 };
type Target = { id: string; social_account_id: string; platform: string; status: string };

async function publishTarget(post: { workspace_id: string; project_id: string; content: string; created_by: string; metadata: { mediaId?: string; mediaKey?: string; mediaType?: string; studioVideoKey?: string; studioThumbnailKey?: string } }, target: Target) {
  const admin = createSupabaseAdminClient();
  const { data: mapping, error: mappingError } = await admin.from("project_social_accounts")
    .select("social_account_id").eq("project_id", post.project_id).eq("social_account_id", target.social_account_id).maybeSingle();
  if (mappingError) throw mappingError;
  if (!mapping) throw new Error("The account is no longer assigned to this project.");

  const { data: account, error } = await admin.from("social_accounts")
    .select("platform,external_account_id,account_token_ciphertext,metadata,social_connections!inner(id,provider,status,access_token_ciphertext,expires_at)")
    .eq("id", target.social_account_id).eq("workspace_id", post.workspace_id).single();
  if (error) throw error;
  const connection = account.social_connections as unknown as { id: string; provider: string; status: string; access_token_ciphertext: string; expires_at: string | null };
  if (connection.status !== "active") throw new Error("Reconnect this account before publishing.");

  const loginKind = instagramLoginKind(connection.provider, account.metadata);
  const instagramLogin = loginKind === "instagram";
  // Facebook Pages, and Instagram accounts reached through a Page, publish with the Page's token.
  // Unified Login accounts publish with the connection's own business token on graph.facebook.com.
  const meta = !loginKind && (account.platform === "facebook" || account.platform === "instagram");
  const pageToken = meta ? account.account_token_ciphertext as string | null : null;
  if (meta && !pageToken) throw new Error("Reconnect Facebook and grant access to the Page to refresh its publishing token.");
  if (!pageToken && !instagramLogin && connection.expires_at && Date.parse(connection.expires_at) <= Date.now()) {
    throw new Error("The access token expired. Reconnect the account and try again.");
  }
  const token = instagramLogin ? await getValidInstagramToken(connection) : await decryptSecret(pageToken ?? connection.access_token_ciphertext);

  let media;
  if (post.metadata.studioVideoKey) {
    // A film from the Inbox: Meta fetches the original file straight from video storage (B2) with a signed link.
    // Its thumbnail becomes the Reel cover on Instagram and the video thumbnail on Facebook.
    const thumbnail = post.metadata.studioThumbnailKey;
    media = { type: "video/mp4", url: signedLink("GET", post.metadata.studioVideoKey, 6 * 60 * 60), ...(thumbnail && { cover: signedLink("GET", thumbnail, 6 * 60 * 60) }) };
  } else if (post.metadata.mediaKey && post.metadata.mediaType) {
    // An attachment from the Posts composer, fetched by the platform straight from video storage (B2).
    media = { type: post.metadata.mediaType, url: signedLink("GET", post.metadata.mediaKey, 6 * 60 * 60) };
  } else if (post.metadata.mediaId && post.metadata.mediaType) {
    // Posts saved before attachments moved to B2 keep their file in Supabase Storage.
    const { data, error } = await admin.storage.from("post-media")
      .createSignedUrl(`${post.created_by}/${post.metadata.mediaId}`, 3600);
    if (error) throw new Error("The attached media is unavailable.");
    media = { type: post.metadata.mediaType, url: data.signedUrl };
  }
  const sent = account.platform === "linkedin"
    ? publishLinkedInPost({ author: account.external_account_id, token, content: post.content, media })
    : publishSocialPost({ platform: account.platform, accountId: account.external_account_id, token, content: post.content, media, instagramLogin });
  return sent
    .catch(async (error) => {
      if (error instanceof ProviderError && error.reconnect) await markConnectionExpired(connection.id);
      throw error;
    });
}

export async function publishQueuedPost(postId: string) {
  if (!publishingEnabled()) return null;
  const admin = createSupabaseAdminClient();
  const now = new Date().toISOString();
  const { data: post, error } = await admin.from("posts").update({ status: "publishing", updated_at: now })
    .eq("id", postId).eq("status", "scheduled").lte("scheduled_for", now)
    .select("id,workspace_id,project_id,created_by,content,metadata").maybeSingle();
  if (error) throw error;
  if (!post) return null;

  const { data: project, error: projectError } = await admin.from("projects").select("status")
    .eq("id", post.project_id).eq("workspace_id", post.workspace_id).maybeSingle();
  if (projectError) throw projectError;
  const { data: targets, error: targetError } = await admin.from("post_targets").select("id,social_account_id,platform,status").eq("post_id", post.id);
  if (targetError) throw targetError;
  const creatorCanPublish = canWriteWorkspace(await getWorkspaceRole(post.created_by, post.workspace_id));

  const results = await Promise.all((targets as Target[]).map(async (target) => {
    let providerPostId: string | undefined;
    let message: string | undefined;
    try {
      if (project?.status !== "active") throw new Error("The project is archived.");
      if (!creatorCanPublish) throw new Error("The post creator can no longer publish in this workspace.");
      providerPostId = await publishTarget(post, target);
    } catch (error) {
      message = getErrorMessage(error).slice(0, 1000);
    }
    const recordedAt = new Date().toISOString();
    const { error } = await admin.from("post_targets").update({
      status: providerPostId ? "published" : "failed",
      provider_post_id: providerPostId ?? null,
      published_at: providerPostId ? recordedAt : null,
      error_message: message ?? null,
      updated_at: recordedAt,
    }).eq("id", target.id);
    if (error) throw error;
    return { targetId: target.id, ok: Boolean(providerPostId), error: message };
  }));
  const succeeded = results.filter((result) => result.ok).length;
  const status = succeeded === 0 ? "failed" : succeeded === results.length ? "published" : "partially_failed";
  const finishedAt = new Date().toISOString();
  const { error: finishError } = await admin.from("posts").update({
    status, published_at: succeeded ? finishedAt : null, updated_at: finishedAt,
  }).eq("id", postId);
  if (finishError) throw finishError;
  return { postId, status, results };
}

/** studioVideoId: an Inbox video, posted straight from video storage (B2) at its original quality. */
export async function createPost(user: User, input: PostInput, studioVideoId?: string) {
  const workspaceId = await ensureDefaultWorkspace(user);
  await assertWorkspaceWriter(user.id, workspaceId);
  if (input.action !== "draft" && !publishingEnabled()) throw new Error("Publishing is paused.");
  const admin = createSupabaseAdminClient();
  const { data: project, error: projectError } = await admin.from("projects").select("id")
    .eq("id", input.projectId).eq("workspace_id", workspaceId).eq("status", "active").maybeSingle();
  if (projectError) throw projectError;
  if (!project) throw new Error("Project not found or archived.");

  const accountIds = [...new Set(input.socialAccountIds)];
  const { data: mappings, error: mappingError } = await admin.from("project_social_accounts")
    .select("social_account_id,social_accounts!inner(platform,external_account_id,workspace_id)").eq("project_id", project.id)
    .eq("social_accounts.workspace_id", workspaceId).in("social_account_id", accountIds);
  if (mappingError) throw mappingError;
  if (mappings?.length !== accountIds.length) throw new Error("Every selected account must be assigned to this project.");
  // One Instagram or Facebook account can be connected through two login methods. Posting to both would post twice.
  const destinations = mappings.map((mapping) => {
    const account = mapping.social_accounts as unknown as { platform: string; external_account_id: string };
    return `${account.platform}:${account.external_account_id}`;
  });
  if (new Set(destinations).size !== destinations.length) {
    throw new Error("The same account is selected twice, once through each connection method. Select it only once.");
  }
  const targets = mappings.map((mapping) => ({
    social_account_id: mapping.social_account_id,
    platform: (mapping.social_accounts as unknown as { platform: string }).platform,
  }));

  let mediaType: string | undefined;
  let mediaSize = 0;
  let studioVideoKey: string | undefined;
  let studioThumbnailKey: string | undefined;
  let mediaKey: string | undefined;
  if (studioVideoId) {
    const { data, error } = await admin.from("studio_videos").select("video_path,poster_path,size_bytes").eq("id", studioVideoId).eq("workspace_id", workspaceId).maybeSingle();
    if (error || !data) throw new Error("The Inbox video is missing.");
    studioVideoKey = data.video_path as string;
    studioThumbnailKey = (data.poster_path as string | null) ?? undefined;
    mediaType = "video/mp4";
    mediaSize = Number(data.size_bytes ?? 0);
  } else if (input.mediaId) {
    mediaKey = postMediaKey(workspaceId, input.mediaId);
    const stored = await objectInfo(mediaKey);
    mediaType = stored.type;
    mediaSize = stored.size;
    if (mediaSize <= 0 || !postMediaTypes.some((type) => type === mediaType) || mediaSize > postMediaLimit(mediaType)) {
      throw new Error("The uploaded media is missing or unsupported.");
    }
  }
  for (const { platform } of targets) {
    const max = textLimits[platform];
    if (!max) throw new Error("Choose the YouTube video composer to upload a Short.");
    if (Array.from(input.content).length > max) throw new Error(`${platform} captions must be at most ${max} characters.`);
    if (platform === "linkedin" && mediaType && mediaType !== "video/mp4") {
      throw new Error("LinkedIn takes an MP4 video or text only in this composer.");
    }
    if (mediaType && platform !== "facebook" && platform !== "instagram" && platform !== "linkedin") {
      throw new Error("Attachments are available for Facebook, Instagram and LinkedIn in this composer.");
    }
    if (platform === "instagram" && (!mediaType || mediaType === "image/png")) {
      throw new Error("Instagram requires a JPEG image or MP4 Reel.");
    }
    if (platform === "instagram" && mediaType === "image/jpeg" && mediaSize > 8 * 1024 * 1024) {
      throw new Error("Instagram JPEG photos must be 8 MB or smaller.");
    }
  }

  if (input.action === "schedule" && !process.env.CRON_SECRET) {
    throw new Error("The scheduler is unavailable. Configure CRON_SECRET and the scheduled worker first.");
  }
  const status = input.action === "draft" ? "draft" : "scheduled";
  const { data: postId, error } = await admin.rpc("enqueue_post", {
    p_workspace: workspaceId, p_project: project.id, p_user: user.id, p_content: input.content,
    p_status: status, p_scheduled_for: input.action === "schedule" ? input.scheduledFor : input.action === "publish" ? new Date().toISOString() : null,
    p_metadata: studioVideoKey ? { studioVideoKey, studioThumbnailKey, mediaType } : { mediaKey, mediaType }, p_targets: targets,
  });
  if (error) throw error;
  if (input.action === "publish") {
    const result = await publishQueuedPost(postId);
    if (result) return result;
    // A concurrent scheduler may already have claimed the post.
    return { postId: postId as string, status: "publishing" as const, results: [] };
  }
  return { postId: postId as string, status, results: [] };
}
