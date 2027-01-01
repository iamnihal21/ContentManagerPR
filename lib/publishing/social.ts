import { callProvider } from "../provider-errors.ts";
import { instagramGraphUrl } from "../social/instagram.ts";


/** cover: a link to the video's thumbnail (JPG), used as the Reel cover on Instagram and the video thumbnail on Facebook. */
type Media = { type: string; url: string; cover?: string };
type ProviderResponse = {
  id?: string;
  post_id?: string;
  status_code?: string;
  data?: { id?: string };
};

async function providerRequest(label: string, url: string, token: string, body?: Record<string, string> | FormData, json = false) {
  const form = body instanceof FormData;
  const { data } = await callProvider<ProviderResponse>(url, {
    family: "meta", label,
    method: body ? "POST" : "GET",
    // A FormData body sets its own multipart Content-Type.
    headers: { Authorization: `Bearer ${token}`, ...(body && !form && { "Content-Type": json ? "application/json" : "application/x-www-form-urlencoded" }) },
    body: body ? (form ? body : json ? JSON.stringify(body) : new URLSearchParams(body)) : undefined,
    retry: !body,
    timeoutMs: 30_000,
  });
  return data;
}

function requireId(id?: string) {
  if (!id) throw new Error("The provider did not return a post ID. Check the account before trying again.");
  return id;
}

export async function publishSocialPost(input: {
  platform: string;
  accountId: string;
  token: string;
  content: string;
  media?: Media;
  /** The account was connected with Instagram Login rather than through a Facebook Page. */
  instagramLogin?: boolean;
}) {
  const { platform, accountId, token, content, media, instagramLogin } = input;
  const graph = `https://graph.facebook.com/${process.env.META_GRAPH_VERSION || "v24.0"}`;
  const account = encodeURIComponent(accountId);
  const video = media?.type === "video/mp4";

  if (platform === "facebook") {
    if (!media) return requireId((await providerRequest("Facebook", `${graph}/${account}/feed`, token, { message: content })).id);
    if (video) {
      const videoGraph = graph.replace("graph.facebook.com", "graph-video.facebook.com");
      const fields = { file_url: media.url, description: content };
      // Facebook takes a custom thumbnail only as an uploaded file, next to the video's link.
      const thumb = media.cover ? await fetch(media.cover, { cache: "no-store" }).then((response) => response.ok ? response.blob() : null, () => null) : null;
      if (!thumb) return requireId((await providerRequest("Facebook", `${videoGraph}/${account}/videos`, token, fields)).id);
      const form = new FormData();
      for (const [name, value] of Object.entries(fields)) form.set(name, value);
      form.set("thumb", thumb, "thumbnail.jpg");
      return requireId((await providerRequest("Facebook", `${videoGraph}/${account}/videos`, token, form)).id);
    }
    const result = await providerRequest("Facebook", `${graph}/${account}/photos`, token, { url: media.url, message: content });
    return requireId(result.post_id ?? result.id);
  }

  if (platform === "instagram" && media) {
    // Instagram Login accounts live on graph.instagram.com and take JSON bodies, as Meta documents.
    const base = instagramLogin ? instagramGraphUrl() : graph;
    const container = await providerRequest("Instagram", `${base}/${account}/media`, token, {
      caption: content,
      ...(video ? { media_type: "REELS", video_url: media.url, ...(media.cover && { cover_url: media.cover }), ...(!instagramLogin && { share_to_feed: "true" }) } : { image_url: media.url }),
    }, Boolean(instagramLogin));
    const creationId = requireId(container.id);
    const processingDeadline = Date.now() + 55_000;
    for (let attempt = 0; attempt < 10 && Date.now() < processingDeadline; attempt++) {
      if (attempt) await new Promise((resolve) => setTimeout(resolve, 5000));
      const { status_code } = await providerRequest("Instagram", `${base}/${encodeURIComponent(creationId)}?fields=status_code`, token);
      if (status_code === "FINISHED") {
        return requireId((await providerRequest("Instagram", `${base}/${account}/media_publish`, token, { creation_id: creationId }, Boolean(instagramLogin))).id);
      }
      if (status_code === "ERROR" || status_code === "EXPIRED") throw new Error("Instagram could not process this file. Check its format and dimensions.");
    }
    throw new Error("Instagram media processing exceeded the publishing window.");
  }

  throw new Error("This post format is unavailable for the selected account.");
}
