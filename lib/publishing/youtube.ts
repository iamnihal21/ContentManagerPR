import { callProvider } from "../provider-errors.ts";
import { getProviderCredentials } from "../social/providers.ts";

export async function refreshGoogleAccessToken(refreshToken: string) {
  const { clientId, clientSecret } = getProviderCredentials("google");
  // Refreshing is safe to repeat, so it retries on outages. A revoked login throws a ProviderError with reconnect set.
  const { data: payload } = await callProvider<{ access_token?: string; expires_in?: number }>("https://oauth2.googleapis.com/token", {
    family: "google", label: "YouTube", method: "POST", retry: true,
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: "refresh_token" }),
  });
  if (!payload.access_token) throw new Error("Google could not refresh the YouTube connection.");
  return { accessToken: payload.access_token, expiresIn: payload.expires_in ?? 3600 };
}

export async function createYouTubeResumableUpload(input: { accessToken: string; title: string; description: string; privacy: "private" | "unlisted" | "public"; mimeType: string; fileSize: number; publishAt?: string }) {
  const url = new URL("https://www.googleapis.com/upload/youtube/v3/videos");
  url.searchParams.set("uploadType", "resumable");
  url.searchParams.set("part", "snippet,status");
  const { response } = await callProvider(url, {
    family: "google", label: "YouTube",
    method: "POST",
    headers: {
      Authorization: `Bearer ${input.accessToken}`,
      "Content-Type": "application/json; charset=UTF-8",
      "X-Upload-Content-Length": String(input.fileSize),
      "X-Upload-Content-Type": input.mimeType,
    },
    body: JSON.stringify({
      snippet: { title: input.title, description: input.description, categoryId: "22" },
      // YouTube publishes a scheduled video itself: it must be uploaded as private with a publishAt time.
      status: input.publishAt
        ? { privacyStatus: "private", publishAt: input.publishAt, selfDeclaredMadeForKids: false }
        : { privacyStatus: input.privacy, selfDeclaredMadeForKids: false },
    }),
  });
  const uploadUrl = new URL(response.headers.get("location") ?? "");
  if (uploadUrl.origin !== "https://www.googleapis.com" || uploadUrl.username || uploadUrl.password ||
      uploadUrl.pathname !== "/upload/youtube/v3/videos" || !uploadUrl.searchParams.get("upload_id")) {
    throw new Error("YouTube returned an unexpected upload URL.");
  }
  return uploadUrl.href;
}

export async function getYouTubeVideo(input: { accessToken: string; videoId: string }) {
  const url = new URL("https://www.googleapis.com/youtube/v3/videos");
  url.searchParams.set("part", "snippet,status");
  url.searchParams.set("id", input.videoId);
  const { data: payload } = await callProvider<{ items?: { id: string; snippet?: { channelId?: string; title?: string }; status?: { privacyStatus?: string; uploadStatus?: string } }[] }>(url, {
    family: "google", label: "YouTube", retry: true, headers: { Authorization: `Bearer ${input.accessToken}` },
  });
  const video = payload.items?.[0];
  if (!video) throw new Error("The uploaded YouTube video could not be found.");
  return video;
}

/** Sets a video's custom thumbnail (a JPG of at most 2 MB). YouTube allows this only on channels that verified a phone
 * number, and the Shorts feed may still show a frame of the video; the thumbnail shows on the channel and in search. */
export async function setYouTubeThumbnail(input: { accessToken: string; videoId: string; image: Blob }) {
  const url = new URL("https://www.googleapis.com/upload/youtube/v3/thumbnails/set");
  url.searchParams.set("videoId", input.videoId);
  url.searchParams.set("uploadType", "media");
  await callProvider(url, {
    family: "google", label: "YouTube", method: "POST",
    headers: { Authorization: `Bearer ${input.accessToken}`, "Content-Type": "image/jpeg" },
    body: input.image,
  });
}
