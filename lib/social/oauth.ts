import { createCodeChallenge, createRandomValue, decryptSecret, encryptSecret } from "./crypto.ts";
import { exchangeFacebookLongLivedToken, exchangeInstagramLongLivedToken, exchangeUnifiedCode, instagramLoginMode, unwrapInstagramData } from "./instagram.ts";
import { getProviderCredentials, providerDefinitions, type SocialProviderId } from "./providers.ts";

export type OAuthSession = { state: string; codeVerifier?: string; workspaceId: string; userId: string; provider: SocialProviderId; createdAt: number };
export type OAuthTokenSet = { accessToken: string; refreshToken?: string; expiresIn?: number; scopes: string[]; providerUserId?: string };

export async function encodeOAuthSession(session: OAuthSession) {
  return encryptSecret(JSON.stringify(session), "postlane-oauth-session");
}

export async function decodeOAuthSession(value?: string): Promise<OAuthSession | null> {
  if (!value) return null;
  try {
    const parsed = JSON.parse(await decryptSecret(value, "postlane-oauth-session")) as OAuthSession;
    const age = Date.now() - parsed.createdAt;
    if (!parsed.state || !parsed.workspaceId || !parsed.userId || !Number.isFinite(age) || age < 0 || age > 10 * 60 * 1000) return null;
    return parsed;
  } catch { return null; }
}

export async function createAuthorizationRequest(provider: SocialProviderId, redirectUri: string, workspaceId: string, userId: string) {
  const definition = providerDefinitions[provider];
  const { clientId } = getProviderCredentials(provider);
  const state = createRandomValue();
  const codeVerifier = definition.supportsPkce ? createRandomValue(64) : undefined;
  const unified = provider === "instagram" && instagramLoginMode() === "unified";
  const authorizationUrl = new URL(unified ? "https://www.facebook.com/dialog/oauth" : definition.authorizationUrl);
  authorizationUrl.searchParams.set("client_id", clientId);
  authorizationUrl.searchParams.set("redirect_uri", redirectUri);
  authorizationUrl.searchParams.set("response_type", "code");
  // A Facebook Login for Business configuration replaces the scope list: Meta can ignore scope on those apps.
  // Unified Login for Instagram works the same way. Either way the configuration holds the permissions, so no scope is sent.
  const configId = unified ? process.env.INSTAGRAM_UNIFIED_CONFIG_ID : provider === "meta" || provider === "facebook" ? metaConfigId(provider) : undefined;
  if (configId) authorizationUrl.searchParams.set("config_id", configId);
  else authorizationUrl.searchParams.set("scope", definition.scopes.join(definition.scopeSeparator));
  authorizationUrl.searchParams.set("state", state);

  if (codeVerifier) {
    authorizationUrl.searchParams.set("code_challenge", await createCodeChallenge(codeVerifier));
    authorizationUrl.searchParams.set("code_challenge_method", "S256");
  }
  if (provider === "google") {
    authorizationUrl.searchParams.set("access_type", "offline");
    // The account chooser lets a user add a second channel instead of silently reusing the first.
    authorizationUrl.searchParams.set("prompt", "consent select_account");
  }
  if (provider === "meta" || provider === "facebook") {
    const graphVersion = process.env.META_GRAPH_VERSION ?? "v24.0";
    authorizationUrl.pathname = `/${graphVersion}/dialog/oauth`;
    // Without rerequest, Facebook reuses the earlier answer and never asks again for a permission that was missing then.
    authorizationUrl.searchParams.set("auth_type", "rerequest");
  }
  if (provider === "instagram") {
    // Always show the sign-in, so Connect another can use a different login instead of the open session.
    if (unified) authorizationUrl.searchParams.set("prompt", "login");
    else authorizationUrl.searchParams.set("force_reauth", "true");
  }

  return { authorizationUrl, session: { state, codeVerifier, workspaceId, userId, provider, createdAt: Date.now() } satisfies OAuthSession };
}

/** META_CONFIG_ID serves Facebook & Instagram; Facebook Pages only can have its own META_PAGES_CONFIG_ID, or share it. */
export function metaConfigId(provider: "meta" | "facebook") {
  const value = (provider === "facebook" ? process.env.META_PAGES_CONFIG_ID?.trim() || process.env.META_CONFIG_ID : process.env.META_CONFIG_ID)?.trim();
  return value || undefined;
}

export async function exchangeAuthorizationCode(provider: SocialProviderId, code: string, redirectUri: string, codeVerifier?: string): Promise<OAuthTokenSet> {
  const definition = providerDefinitions[provider];
  const { clientId, clientSecret } = getProviderCredentials(provider);
  if (provider === "instagram" && instagramLoginMode() === "unified") {
    const unifiedToken = await exchangeUnifiedCode(code, clientId, clientSecret, redirectUri);
    return { accessToken: unifiedToken.accessToken, expiresIn: unifiedToken.expiresIn, scopes: [] };
  }
  if (provider === "instagram") return exchangeInstagramCode(code, redirectUri, clientId, clientSecret);
  const body = new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: redirectUri, client_id: clientId });
  const headers: HeadersInit = { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" };

  if (codeVerifier) body.set("code_verifier", codeVerifier);
  body.set("client_secret", clientSecret);

  const tokenUrl = new URL(definition.tokenUrl);
  if (provider === "meta" || provider === "facebook") {
    const graphVersion = process.env.META_GRAPH_VERSION ?? "v24.0";
    tokenUrl.pathname = `/${graphVersion}/oauth/access_token`;
  }
  const response = await fetch(tokenUrl, { method: "POST", headers, body, cache: "no-store" });
  const payload = await response.json() as Record<string, unknown>;
  if (!response.ok || typeof payload.access_token !== "string") {
    // Google and LinkedIn send error_description; Meta sends { error: { message } }. Neither contains a secret.
    const metaMessage = typeof payload.error === "object" && payload.error ? (payload.error as { message?: unknown }).message : undefined;
    const message = typeof payload.error_description === "string" ? payload.error_description
      : typeof metaMessage === "string" ? `The provider rejected the authorization code: ${metaMessage}` : "The provider rejected the authorization code.";
    throw new Error(message);
  }

  const tokens: OAuthTokenSet = {
    accessToken: payload.access_token,
    refreshToken: typeof payload.refresh_token === "string" ? payload.refresh_token : undefined,
    expiresIn: typeof payload.expires_in === "number" ? payload.expires_in : undefined,
    scopes: typeof payload.scope === "string" ? payload.scope.split(/[ ,]+/).filter(Boolean) : definition.scopes,
    providerUserId: typeof payload.user_id === "string" ? payload.user_id : undefined,
  };
  if (provider === "meta" || provider === "facebook") {
    // Page tokens taken from a short-lived user token stop working within hours.
    try {
      const longLived = await exchangeFacebookLongLivedToken(tokens.accessToken, clientId, clientSecret);
      return { ...tokens, accessToken: longLived.accessToken, expiresIn: longLived.expiresIn };
    } catch {
      console.error("Facebook long-lived token exchange failed", { provider });
    }
  }
  return tokens;
}

async function exchangeInstagramCode(code: string, redirectUri: string, clientId: string, clientSecret: string): Promise<OAuthTokenSet> {
  // Meta documents this call as a multipart form post.
  const form = new FormData();
  for (const [key, value] of Object.entries({ client_id: clientId, client_secret: clientSecret, grant_type: "authorization_code", redirect_uri: redirectUri, code })) form.set(key, value);
  const response = await fetch(providerDefinitions.instagram.tokenUrl, { method: "POST", body: form, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15_000) });
  const payload = await response.json().catch(() => ({})) as { error_message?: unknown };
  const entry = unwrapInstagramData<{ access_token?: unknown; permissions?: unknown }>(payload);
  if (!response.ok || typeof entry?.access_token !== "string") {
    throw new Error(typeof payload.error_message === "string" ? payload.error_message : "Instagram rejected the authorization code.");
  }
  const longLived = await exchangeInstagramLongLivedToken(entry.access_token, clientSecret);
  const permissions = entry.permissions;
  return {
    accessToken: longLived.accessToken,
    expiresIn: longLived.expiresIn,
    scopes: Array.isArray(permissions) ? permissions.map(String)
      : typeof permissions === "string" ? permissions.split(/[ ,]+/).filter(Boolean) : providerDefinitions.instagram.scopes,
  };
}
