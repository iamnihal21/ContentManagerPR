import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { getErrorMessage } from "@/lib/errors";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { finishDelivery, startUpload, StudioError } from "@/lib/studio/delivery";
import { deliverySchema, parseDelivery, studioMaxFile, uploadSizesSchema } from "@/lib/studio/schema";
import { storageHost, storageReady } from "@/lib/studio/storage";

// The portal as a claude.ai connector. The PropShort Project calls these tools at the end of a video: Claude uploads
// the files, exactly as made, from its code sandbox to signed storage links, then sends the delivery. The video lands
// in the Inbox, waiting for the owner's Approve. When the owner asks for changes, Claude reads the notes from here.
// These tools cannot post, schedule or read anything else.

const localName = { video: "final.mp4", clean: "final_no_music.mp4", poster: "thumbnail.jpg" } as const;
const inboxUrl = () => `${(process.env.NEXT_PUBLIC_APP_URL ?? "").replace(/\/$/, "")}/inbox`;

const text = (value: unknown) => ({ content: [{ type: "text" as const, text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }] });
const failure = (message: string) => ({ ...text(message), isError: true });
const quote = (value: string) => `'${value.replace(/'/g, `'\\''`)}'`;
const uploadIdSchema = z.string().regex(/^[0-9a-f-]{36}$/i, "That is not an upload id the portal gave out.");

const blockedHelp = () => `If curl fails with a network error, "host not allowed" or "blocked", Claude's sandbox cannot reach the video storage. The owner adds ${storageHost()} once under claude.ai Settings > Capabilities > Code execution > Additional allowed domains; then run the same commands again.`;

export function portalServer(workspaceId: string) {
  const server = new McpServer({ name: "propshort-portal", version: "1.2.0" });
  const videos = () => createSupabaseAdminClient().from("studio_videos");

  server.registerTool("check_portal", {
    title: "Check the PropShort portal",
    description: "Checks the connection to the owner's PropShort portal before sending a video. Free and safe: it changes nothing.",
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, async () => {
    const { count } = await videos().select("id", { count: "exact", head: true }).eq("workspace_id", workspaceId).eq("status", "waiting");
    return text({
      connected: true, storageReady: storageReady(), waitingInInbox: count ?? 0, maxFileMB: studioMaxFile / 1024 / 1024, storageHost: storageHost(),
      quality: "Send the exact final video files. Never re-encode, compress or shrink them for the portal: each is stored as it is.",
      thumbnail: "Required for every video: thumbnail.jpg, 1080x1920 JPG, at most 2 MB. It becomes the cover on Instagram, Facebook and YouTube.",
      howToSend: "1) start_video_upload with the exact byte sizes (film and thumbnail), 2) run the curl commands it returns from the code sandbox, 3) send_video_to_portal with the upload_id and the delivery.",
    });
  });

  server.registerTool("start_video_upload", {
    title: "Start sending a video to the portal",
    description: "Step 1 of 2 to send a finished PropShort video to the portal Inbox. Give the exact byte size of each file, as made: never re-encode or compress the videos for the portal (each up to 300 MB). The thumbnail is required (thumbnail.jpg, 1080x1920, at most 2 MB). Returns an upload_id and one ready curl command per file. Run those commands in the code sandbox, then call send_video_to_portal. The links expire in 2 hours.",
    inputSchema: {
      video_bytes: z.number().int().positive().describe("Size in bytes of the finished film (final.mp4)."),
      clean_bytes: z.number().int().positive().optional().describe("Size in bytes of the version without music (final_no_music.mp4), if there is one."),
      thumbnail_bytes: z.number().int().positive().optional().describe("Size in bytes of the thumbnail (thumbnail.jpg, 1080x1920 JPG, at most 2 MB). Required for every video."),
      poster_bytes: z.number().int().positive().optional().describe("Older name for thumbnail_bytes: use thumbnail_bytes."),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, async ({ video_bytes, clean_bytes, thumbnail_bytes, poster_bytes }) => {
    const sizes = uploadSizesSchema.safeParse({ video: video_bytes, clean: clean_bytes, poster: thumbnail_bytes ?? poster_bytes });
    if (!sizes.success) return failure(sizes.error.issues[0]?.message ?? "Check the sizes.");
    try {
      const { uploadId, targets } = await startUpload(workspaceId, sizes.data);
      return text({
        upload_id: uploadId,
        uploads: targets.map((target) => ({
          file: localName[target.file],
          curl: `curl -sS -f -X PUT ${Object.entries(target.headers).map(([name, value]) => `-H ${quote(`${name}: ${value}`)}`).join(" ")} --data-binary @${localName[target.file]} ${quote(target.url)}`,
        })),
        next: "Run each curl from the folder with the files (change the file name after @ if yours differs, for example poster.jpg). Each must finish without an error. Then call send_video_to_portal with this upload_id.",
        ifBlocked: blockedHelp(),
      });
    } catch (error) {
      return failure(error instanceof StudioError ? error.message : `The portal could not start the upload: ${getErrorMessage(error)}`);
    }
  });

  server.registerTool("send_video_to_portal", {
    title: "Send the video to the portal Inbox",
    description: "Step 2 of 2: after the curl uploads succeeded, puts the video in the owner's Inbox with its delivery, exactly the fields of delivery.json. The owner checks it and approves the posting there: this never posts anything by itself. When this video fixes one the owner sent back, give that video's upload id as replaces_upload_id.",
    inputSchema: {
      upload_id: uploadIdSchema.describe("The upload_id from start_video_upload."),
      replaces_upload_id: uploadIdSchema.optional().describe("When this is a fixed version: the upload_id of the video the owner asked changes for."),
      ...deliverySchema.shape,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, async ({ upload_id, replaces_upload_id, ...fields }) => {
    const parsed = parseDelivery(fields);
    if ("error" in parsed) return failure(`The delivery does not fit: ${parsed.error}`);
    try {
      const result = await finishDelivery(workspaceId, upload_id, parsed.delivery, "claude");
      if (replaces_upload_id) await videos().update({ status: "replaced" }).eq("workspace_id", workspaceId).eq("upload_id", replaces_upload_id).eq("status", "changes");
      return text(`Done: "${parsed.delivery.title}" is in the Inbox at ${inboxUrl()} with its thumbnail, waiting for the owner's approval.${result.withClean ? "" : " It arrived without the version without music."}`);
    } catch (error) {
      return failure(error instanceof StudioError ? error.message : `The portal could not take the video: ${getErrorMessage(error)}`);
    }
  });

  server.registerTool("get_change_requests", {
    title: "Read the owner's change requests",
    description: "Returns the changes the owner asked for in the portal Inbox, newest first: the video's title, its upload_id and the owner's notes. Call it when the owner writes \"fix\". Make exactly those changes, then send the new video with replaces_upload_id set to that upload_id. Free and safe: it changes nothing.",
    inputSchema: { upload_id: uploadIdSchema.optional().describe("Only this video's request: the upload_id you sent it with, if you know it.") },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, async ({ upload_id }) => {
    let query = videos().select("title,upload_id,review_note,reviewed_at").eq("workspace_id", workspaceId).eq("status", "changes");
    if (upload_id) query = query.eq("upload_id", upload_id);
    const { data, error } = await query.order("reviewed_at", { ascending: false }).limit(5);
    if (error) return failure(`The portal could not read the change requests: ${error.message}`);
    if (!data?.length) return text("There are no open change requests in the portal.");
    return text(data.map((row) => ({ title: row.title, upload_id: row.upload_id, asked: row.reviewed_at, changes: row.review_note })));
  });

  return server;
}
