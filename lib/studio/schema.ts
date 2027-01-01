import { z } from "zod";

// What a finished video brings with it. The claude.ai Project sends this through the portal connector, or the owner
// drops Claude's delivery.json into the Inbox. Both use the same shape (camelCase, as in delivery.json).

/**
 * Videos arrive exactly as Claude made them, never re-encoded, and are stored as one file each in Backblaze B2.
 * 300 MB is Instagram's limit for a Reel. Every video comes with a thumbnail (stored as "poster"): the cover on
 * Instagram, Facebook and YouTube. 2 MB is YouTube's limit for a thumbnail.
 */
export const studioMaxFile = 300 * 1024 * 1024;
export const studioMaxPoster = 2 * 1024 * 1024;

export const uploadFiles = {
  video: { name: "video.mp4", type: "video/mp4", label: "the film" },
  clean: { name: "clean.mp4", type: "video/mp4", label: "the version without music" },
  poster: { name: "poster.jpg", type: "image/jpeg", label: "the thumbnail" },
} as const;
export type UploadFile = keyof typeof uploadFiles;

const fileSize = (label: string, max: number, why: string) => z.number().int().positive().max(max, `${label} must be ${Math.round(max / 1024 / 1024)} MB or smaller (${why}).`);

export const uploadSizesSchema = z.object({
  video: fileSize("The film", studioMaxFile, "Instagram's limit for a Reel"),
  clean: fileSize("The version without music", studioMaxFile, "Instagram's limit for a Reel").optional(),
  poster: z.number({ error: "The thumbnail is missing: every video needs one (thumbnail.jpg, 1080x1920)." }).int().positive()
    .max(studioMaxPoster, "The thumbnail must be 2 MB or smaller (YouTube's limit). Save it again as JPG at quality 85."),
});
export type UploadSizes = z.infer<typeof uploadSizesSchema>;

const postsSchema = z.object({
  instagram: z.string().trim().min(1, "The Instagram and Facebook caption is missing.").max(2200),
  youtube: z.object({ title: z.string().trim().min(1, "The YouTube title is missing.").max(100), description: z.string().trim().max(5000).default("") }),
  linkedin: z.string().trim().max(3000).default(""),
  x: z.string().trim().max(280).default(""),
  threads: z.string().trim().max(500).default(""),
});

const claimSchema = z.object({
  fact: z.string().trim().min(1).max(500),
  source: z.string().trim().max(200).default(""),
  link: z.string().trim().max(1000).optional(),
  date: z.string().trim().max(40).optional(),
});

export const deliverySchema = z.object({
  title: z.string().trim().min(1, "The title is missing.").max(200),
  posts: postsSchema,
  claims: z.array(claimSchema).max(40).default([]),
  confirm: z.array(z.string().trim().min(1).max(500)).max(20).default([]),
  score: z.number().int().min(0).max(100).optional(),
  look: z.number().int().min(1).max(6).optional(),
  seconds: z.number().positive().max(600).optional(),
  screens: z.number().int().min(1).max(200).optional(),
  longest: z.number().positive().max(60).optional(),
  voiceTakes: z.number().int().min(0).max(2).optional(),
  brand: z.enum(["ps", "pc"]).default("ps"),
  script: z.string().max(20000).optional(),
  logLine: z.string().max(500).optional(),
});

export type Delivery = z.infer<typeof deliverySchema>;
export type StudioPosts = z.infer<typeof postsSchema>;
export type StudioClaim = z.infer<typeof claimSchema>;

/**
 * Reads Claude's delivery.json. Older deliveries wrote numbers as text and used snake_case for a few fields,
 * so those are accepted too. Returns the first problem in plain words when it does not fit.
 */
export function parseDelivery(value: unknown): { delivery: Delivery } | { error: string } {
  const raw = (typeof value === "object" && value ? value : {}) as Record<string, unknown>;
  const number = (key: string, ...aliases: string[]) => {
    const found = [key, ...aliases].map((name) => raw[name]).find((entry) => entry !== undefined && entry !== null && entry !== "");
    const parsed = typeof found === "string" ? Number.parseFloat(found) : found;
    return typeof parsed === "number" && Number.isFinite(parsed) ? parsed : undefined;
  };
  const rounded = (value: number | undefined) => value === undefined ? undefined : Math.round(value);
  const candidate = {
    ...raw,
    score: rounded(number("score")), look: rounded(number("look")), seconds: number("seconds"), screens: rounded(number("screens")),
    longest: number("longest"), voiceTakes: rounded(number("voiceTakes", "voice_takes")),
    logLine: raw.logLine ?? raw.log_line, brand: raw.brand === "pc" ? "pc" : "ps",
  };
  const parsed = deliverySchema.safeParse(candidate);
  if (parsed.success) return { delivery: parsed.data };
  const issue = parsed.error.issues[0];
  return { error: issue ? `${issue.message}${issue.path.length ? ` (${issue.path.join(".")})` : ""}` : "The delivery does not fit." };
}

/** Where an upload's files live in the video bucket: one folder per upload, fixed file names. */
export const uploadPath = (workspaceId: string, uploadId: string, file: UploadFile) => `${workspaceId}/${uploadId}/${uploadFiles[file].name}`;

export const changeNotesSchema = z.string().trim().min(3, "Say what should change.").max(3000);

