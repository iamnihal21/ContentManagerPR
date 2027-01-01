import { z } from "zod";

export const postMediaTypes = ["image/jpeg", "image/png", "video/mp4"] as const;
/** Videos go up to 300 MB (Instagram's limit for a Reel); photos up to 50 MB. Both are stored in Backblaze B2. */
export const postVideoLimit = 300 * 1024 * 1024;
export const postPhotoLimit = 50 * 1024 * 1024;
export const postMediaLimit = (type: string) => type === "video/mp4" ? postVideoLimit : postPhotoLimit;
/** Where an attachment from the Posts composer lives in video storage (B2). */
export const postMediaKey = (workspaceId: string, mediaId: string) => `posts/${workspaceId}/${mediaId}`;

export const postInputSchema = z.object({
  projectId: z.uuid(),
  content: z.string().trim().max(3000, "Posts can contain at most 3,000 characters."),
  socialAccountIds: z.array(z.uuid()).min(1, "Select at least one account.").max(50, "Select at most 50 accounts per post."),
  action: z.enum(["draft", "publish", "schedule"]),
  scheduledFor: z.iso.datetime().optional(),
  mediaId: z.uuid().optional(),
}).refine((post) => Boolean(post.content || post.mediaId), "Write a caption or attach media.")
  .refine((post) => post.action !== "schedule" || Boolean(post.scheduledFor && Date.parse(post.scheduledFor) > Date.now()), "Choose a time in the future.");
