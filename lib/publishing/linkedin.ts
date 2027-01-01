import { callProvider } from "../provider-errors.ts";

/**
 * LinkedIn posting through the versioned REST API (Posts API + Videos API).
 * A member profile posts as urn:li:person:<id> with w_member_social; a company page as
 * urn:li:organization:<id> with w_organization_social (Community Management API).
 */
export const linkedinApi = "https://api.linkedin.com";
export const linkedinVersion = () => process.env.LINKEDIN_API_VERSION || "202611";
/** LinkedIn's limit for an organic post's text. */
export const linkedinTextLimit = 3000;

export function linkedinHeaders(token: string, json = false): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    "Linkedin-Version": linkedinVersion(),
    "X-Restli-Protocol-Version": "2.0.0",
    ...(json && { "Content-Type": "application/json" }),
  };
}

const reserved = /[\\|{}@[\]()<>#*_~]/g;
const escapeLittle = (text: string) => text.replace(reserved, (character) => `\\${character}`);

/**
 * Post text in LinkedIn's "little" format: reserved characters are escaped so they show as typed,
 * and #words become real, clickable hashtags.
 */
export function linkedinCommentary(text: string) {
  let out = "", last = 0;
  for (const match of text.matchAll(/(^|[^\p{L}\p{N}_&])#([\p{L}\p{N}_]+)/gu)) {
    const start = match.index + match[1].length;
    out += escapeLittle(text.slice(last, start)) + `{hashtag|\\#|${escapeLittle(match[2])}}`;
    last = start + 1 + match[2].length;
  }
  return out + escapeLittle(text.slice(last));
}

type Video = { type: string; url: string; cover?: string };
type InitializeResponse = { value?: { video?: string; uploadToken?: string; thumbnailUploadUrl?: string;
  uploadInstructions?: { uploadUrl: string; firstByte: number; lastByte: number }[] } };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function download(url: string, what: string) {
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(120_000) }).catch(() => null);
  if (!response?.ok) throw new Error(`The ${what} could not be read from storage. Try again.`);
  return new Uint8Array(await response.arrayBuffer());
}

/** Uploads an MP4 owned by `author` and returns its urn:li:video id. */
async function uploadVideo(author: string, token: string, media: Video) {
  const label = "LinkedIn";
  const bytes = await download(media.url, "video");
  // The thumbnail is optional: without it LinkedIn picks a frame itself.
  const thumbnail = media.cover ? await download(media.cover, "thumbnail").catch(() => null) : null;

  const { data } = await callProvider<InitializeResponse>(`${linkedinApi}/rest/videos?action=initializeUpload`, {
    family: "linkedin", label, method: "POST", headers: linkedinHeaders(token, true), timeoutMs: 30_000,
    body: JSON.stringify({ initializeUploadRequest: { owner: author, fileSizeBytes: bytes.byteLength, uploadCaptions: false, uploadThumbnail: Boolean(thumbnail) } }),
  });
  const { video, uploadToken = "", uploadInstructions = [], thumbnailUploadUrl } = data.value ?? {};
  if (!video || !uploadInstructions.length) throw new Error("LinkedIn did not accept the video upload. Try again.");

  // Parts go up in order; each part's ETag proves it arrived and is sent back when finishing.
  const partIds: string[] = [];
  for (const part of uploadInstructions) {
    const { response } = await callProvider<unknown>(part.uploadUrl, {
      family: "linkedin", label, method: "PUT", timeoutMs: 120_000,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/octet-stream" },
      body: bytes.slice(part.firstByte, part.lastByte + 1),
    });
    const etag = response.headers.get("etag");
    if (!etag) throw new Error("LinkedIn did not confirm a part of the video. Try again.");
    partIds.push(etag);
  }
  if (thumbnail && thumbnailUploadUrl) {
    await callProvider<unknown>(thumbnailUploadUrl, {
      family: "linkedin", label, method: "PUT", timeoutMs: 30_000,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/octet-stream", "media-type-family": "STILLIMAGE" },
      body: thumbnail,
    }).catch((error) => console.error("LinkedIn thumbnail upload failed; LinkedIn will pick a frame", error instanceof Error ? error.message : error));
  }
  await callProvider<unknown>(`${linkedinApi}/rest/videos?action=finalizeUpload`, {
    family: "linkedin", label, method: "POST", headers: linkedinHeaders(token, true), timeoutMs: 30_000,
    body: JSON.stringify({ finalizeUploadRequest: { video, uploadToken, uploadedPartIds: partIds } }),
  });

  // Wait (briefly) until LinkedIn has processed the file, so the post goes out with a playable video.
  const deadline = Date.now() + 60_000;
  for (let attempt = 0; Date.now() < deadline; attempt++) {
    if (attempt) await sleep(4000);
    const { data: state } = await callProvider<{ status?: string }>(`${linkedinApi}/rest/videos/${encodeURIComponent(video)}`, {
      family: "linkedin", label, headers: linkedinHeaders(token), retry: true,
    });
    if (state.status === "AVAILABLE") break;
    if (state.status === "PROCESSING_FAILED") throw new Error("LinkedIn could not process this video. Check that it is an H.264/AAC MP4 between 3 seconds and 30 minutes.");
  }
  return video;
}

/**
 * Publishes one LinkedIn post and returns its URN (urn:li:share:… or urn:li:ugcPost:…).
 * `author` is the account's URN as saved at connect time.
 */
export async function publishLinkedInPost(input: { author: string; token: string; content: string; media?: Video; title?: string }) {
  const { author, token, content, media, title } = input;
  if (!/^urn:li:(person|organization):[\w-]+$/.test(author)) throw new Error("Reconnect this LinkedIn account: its ID is not a LinkedIn member or page.");
  if (Array.from(content).length > linkedinTextLimit) throw new Error(`LinkedIn posts must be at most ${linkedinTextLimit.toLocaleString("en-IN")} characters.`);
  if (media && media.type !== "video/mp4") throw new Error("LinkedIn posts from the portal take an MP4 video or text only.");
  if (!media && !content.trim()) throw new Error("Write the LinkedIn post text.");

  const video = media ? await uploadVideo(author, token, media) : undefined;
  const { response } = await callProvider<unknown>(`${linkedinApi}/rest/posts`, {
    family: "linkedin", label: "LinkedIn", method: "POST", headers: linkedinHeaders(token, true), timeoutMs: 30_000,
    body: JSON.stringify({
      author,
      commentary: linkedinCommentary(content),
      visibility: "PUBLIC",
      distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] },
      ...(video && { content: { media: { id: video, ...(title && { title: title.slice(0, 200) }) } } }),
      lifecycleState: "PUBLISHED",
      isReshareDisabledByAuthor: false,
    }),
  });
  const id = response.headers.get("x-restli-id") ?? response.headers.get("x-linkedin-id");
  if (!id) throw new Error("LinkedIn did not return a post ID. Check the account before trying again.");
  return id;
}
