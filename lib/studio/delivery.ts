import { randomUUID } from "node:crypto";
import type { User } from "@supabase/supabase-js";
import { getDefaultWorkspaceId } from "@/lib/social/connections";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { objectSize, signedLink, StorageNotReady, storageReady } from "@/lib/studio/storage";
import { hashConnectorKey, readConnectorKey } from "@/lib/studio/token";
import { uploadFiles, uploadPath, type Delivery, type UploadFile, type UploadSizes } from "@/lib/studio/schema";

// A finished video comes into the Inbox in two moves: start an upload (links to put the files straight into the B2
// video storage, exactly as made), then finish it with the delivery (title, posts, facts). The claude.ai connector and
// the Inbox's "Add a video from Claude" both use these, so they check exactly the same things.

export class StudioError extends Error {}

/** The signed-in owner and their workspace, or null when signed out or without a database. */
export async function studioOwner(): Promise<{ user: User; workspaceId: string } | null> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return null;
  const auth = await createSupabaseServerClient();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return null;
  const workspaceId = await getDefaultWorkspaceId(user.id);
  return workspaceId ? { user, workspaceId } : null;
}

/** The workspace a connector key belongs to, or null. Notes when it was last used. */
export async function connectorWorkspace(key: string | null | undefined): Promise<string | null> {
  const valid = readConnectorKey(key);
  if (!valid) return null;
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.from("studio_connectors").update({ last_used_at: new Date().toISOString() })
    .eq("token_hash", hashConnectorKey(valid)).select("workspace_id").maybeSingle();
  if (error || !data) return null;
  return data.workspace_id as string;
}

export type ConnectorStatus = { connected: boolean; lastUsed: string | null; setupNeeded: boolean; storageReady: boolean };

export async function connectorStatus(workspaceId: string): Promise<ConnectorStatus> {
  const { data, error } = await createSupabaseAdminClient().from("studio_connectors").select("last_used_at").eq("workspace_id", workspaceId).maybeSingle();
  if (error) return { connected: false, lastUsed: null, setupNeeded: true, storageReady: storageReady() };
  return { connected: Boolean(data), lastUsed: (data?.last_used_at as string | null) ?? null, setupNeeded: false, storageReady: storageReady() };
}

export type UploadTarget = { file: UploadFile; url: string; headers: Record<string, string> };

/** Links, valid for 2 hours, to put each file straight into video storage with one HTTP PUT, whatever its size. */
export async function startUpload(workspaceId: string, sizes: UploadSizes): Promise<{ uploadId: string; targets: UploadTarget[] }> {
  if (!storageReady()) throw new StudioError(new StorageNotReady().message);
  const uploadId = randomUUID();
  const files = (Object.keys(uploadFiles) as UploadFile[]).filter((file) => sizes[file]);
  const targets = files.map((file) => ({ file, url: signedLink("PUT", uploadPath(workspaceId, uploadId, file), 2 * 60 * 60), headers: { "Content-Type": uploadFiles[file].type } }));
  return { uploadId, targets };
}

/** Puts the uploaded video in the Inbox with its delivery. The film and its thumbnail must have arrived; the version
 * without music is optional. */
export async function finishDelivery(workspaceId: string, uploadId: string, delivery: Delivery, source: "claude" | "upload") {
  if (!/^[0-9a-f-]{36}$/i.test(uploadId)) throw new StudioError("That upload id is not one the portal gave out.");
  if (!storageReady()) throw new StudioError(new StorageNotReady().message);
  const [video, clean, poster] = await Promise.all((["video", "clean", "poster"] as const).map((file) => objectSize(uploadPath(workspaceId, uploadId, file))));
  if (!video) throw new StudioError("The film has not arrived in storage. Run its upload command first, then send again.");
  if (!poster) throw new StudioError("The thumbnail has not arrived in storage. Make thumbnail.jpg, run its upload command, then send again.");
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.from("studio_videos").insert({
    workspace_id: workspaceId, upload_id: uploadId, source, title: delivery.title, look: delivery.look ?? null,
    seconds: delivery.seconds ?? null, score: delivery.score ?? null, screens: delivery.screens ?? null, longest: delivery.longest ?? null,
    voice_takes: delivery.voiceTakes ?? null, brand: delivery.brand,
    video_path: uploadPath(workspaceId, uploadId, "video"), clean_path: clean ? uploadPath(workspaceId, uploadId, "clean") : null,
    poster_path: uploadPath(workspaceId, uploadId, "poster"), size_bytes: video,
    confirm: delivery.confirm, claims: delivery.claims, posts: delivery.posts, script: delivery.script ?? null, log_line: delivery.logLine ?? null,
  }).select("id").single();
  if (error?.code === "23505") throw new StudioError("This upload is already in the Inbox.");
  if (error) throw error;
  return { videoId: data.id as string, withClean: Boolean(clean) };
}
