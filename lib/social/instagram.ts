// Instagram API with Instagram Login: business and creator accounts connect without a Facebook Page.
// Endpoints and response shapes follow Meta's Business Login for Instagram documentation.

export function instagramGraphUrl() {
  return `https://graph.instagram.com/${process.env.INSTAGRAM_GRAPH_VERSION || "v27.0"}`;
}

/** Some Instagram responses wrap their result in a `data` array and some do not. */
export function unwrapInstagramData<T>(payload: unknown): T | undefined {
  if (payload && typeof payload === "object" && Array.isArray((payload as { data?: unknown }).data)) {
    return (payload as { data: T[] }).data[0];
  }
  return payload as T | undefined;
}

type TokenReply = { access_token?: unknown; expires_in?: unknown };

async function requestToken(url: URL, failure: string) {
  const response = await fetch(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15_000) });
  const payload = await response.json().catch(() => ({})) as TokenReply;
  if (!response.ok || typeof payload.access_token !== "string") throw new Error(failure);
  return { accessToken: payload.access_token, expiresIn: typeof payload.expires_in === "number" ? payload.expires_in : 60 * 86400 };
}

/** Swaps the one-hour token from the login for a 60-day token. Server-side only: it sends the app secret. */
export function exchangeInstagramLongLivedToken(shortLivedToken: string, clientSecret: string) {
  const url = new URL("https://graph.instagram.com/access_token");
  url.search = new URLSearchParams({ grant_type: "ig_exchange_token", client_secret: clientSecret, access_token: shortLivedToken }).toString();
  return requestToken(url, "Instagram could not issue a long-lived token.");
}

/** Extends a long-lived token by 60 days. Meta allows this once the token is a day old and still valid. */
export function refreshInstagramToken(longLivedToken: string) {
  const url = new URL("https://graph.instagram.com/refresh_access_token");
  url.search = new URLSearchParams({ grant_type: "ig_refresh_token", access_token: longLivedToken }).toString();
  return requestToken(url, "Instagram could not refresh the login. Reconnect the account.");
}

/** Facebook equivalent: a long-lived user token, whose Page tokens then do not expire on the same short timer. */
export function exchangeFacebookLongLivedToken(shortLivedToken: string, clientId: string, clientSecret: string) {
  const url = new URL(`https://graph.facebook.com/${process.env.META_GRAPH_VERSION || "v24.0"}/oauth/access_token`);
  url.search = new URLSearchParams({ grant_type: "fb_exchange_token", client_id: clientId, client_secret: clientSecret, fb_exchange_token: shortLivedToken }).toString();
  return requestToken(url, "Facebook could not issue a long-lived token.");
}

/**
 * Newer Meta apps cannot use Instagram Login. They use Unified Login: a Facebook Login for Business
 * configuration (config_id) that grants Instagram assets, with no Facebook Page and no separate Instagram app ID.
 */
export function instagramLoginMode(): "unified" | "instagram" {
  return process.env.INSTAGRAM_UNIFIED_CONFIG_ID ? "unified" : "instagram";
}

export function unifiedGraphUrl() {
  return `https://graph.facebook.com/${process.env.INSTAGRAM_GRAPH_VERSION || "v27.0"}`;
}

/** How an Instagram account was connected: "instagram" (graph.instagram.com), "unified", or undefined for Facebook Page links. */
export function instagramLoginKind(provider: string, metadata: unknown): "instagram" | "unified" | undefined {
  const login = (metadata as { login?: unknown } | null)?.login;
  if (login === "unified") return "unified";
  if (login === "instagram" || provider === "instagram") return "instagram";
  return undefined;
}

/** Unified Login code exchange: a GET with the Meta app ID and secret, returning a business system-user token. */
export async function exchangeUnifiedCode(code: string, clientId: string, clientSecret: string, redirectUri: string) {
  const attempt = async (withRedirect: boolean) => {
    const url = new URL(`${unifiedGraphUrl()}/oauth/access_token`);
    url.search = new URLSearchParams({ client_id: clientId, client_secret: clientSecret, code, ...(withRedirect && { redirect_uri: redirectUri }) }).toString();
    const response = await fetch(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15_000) });
    const payload = await response.json().catch(() => ({})) as { access_token?: unknown; expires_in?: unknown; error?: { message?: unknown } };
    return { response, payload };
  };
  // Meta's Unified page lists only client_id, client_secret and code. Retry with redirect_uri only if Meta asks for it.
  let result = await attempt(false);
  const message = () => typeof result.payload.error?.message === "string" ? result.payload.error.message : "";
  if (!result.response.ok && /redirect_uri/i.test(message())) result = await attempt(true);
  if (!result.response.ok || typeof result.payload.access_token !== "string") throw new Error(message() || "Instagram rejected the authorization code.");
  const expiresIn = result.payload.expires_in;
  return { accessToken: result.payload.access_token, expiresIn: typeof expiresIn === "number" && expiresIn > 0 ? expiresIn : undefined };
}
