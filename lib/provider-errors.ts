/**
 * One error type for every Facebook, Instagram, YouTube and LinkedIn API call, so callers can react to
 * the kind of failure (reconnect, wait, fix input) instead of parsing provider messages.
 */
export type ProviderErrorKind = "auth" | "permission" | "rate_limit" | "invalid" | "unavailable";
export type ProviderFamily = "meta" | "google" | "linkedin";

type ProviderErrorOptions = { status?: number; code?: number | string; retryAfterMs?: number; reconnect?: boolean };

export class ProviderError extends Error {
  readonly kind: ProviderErrorKind;
  readonly options: ProviderErrorOptions;
  constructor(message: string, kind: ProviderErrorKind, options: ProviderErrorOptions = {}) {
    super(message);
    this.name = "ProviderError";
    this.kind = kind;
    this.options = options;
  }
  /** The saved login is dead (expired or revoked): only reconnecting fixes it. */
  get reconnect() { return Boolean(this.options.reconnect); }
}

type MetaBody = { error?: { code?: number; error_subcode?: number; message?: string; error_user_msg?: string; is_transient?: boolean } };
type LinkedInBody = { status?: number; code?: string; serviceErrorCode?: number; message?: string; error?: string; error_description?: string };
type GoogleBody = { error?: string | { code?: number; message?: string; status?: string; errors?: { reason?: string }[] }; error_description?: string };

const metaRateLimitCodes = new Set([4, 17, 32, 613, 80001, 80002, 80003, 80004, 80005, 80006, 80008, 80009, 80014]);
const metaReconnectCodes = new Set([190, 102, 463, 467]);
const instagramMediaMessages: Record<number, string> = {
  2207003: "Instagram took too long to download the media. Try again.",
  2207004: "This image is too large for Instagram. Use a JPEG under 8 MB.",
  2207005: "Instagram does not support this image format. Use a JPEG.",
  2207009: "Instagram does not accept this aspect ratio. Use between 4:5 and 1.91:1 for photos, or 9:16 for Reels.",
  2207020: "The media link expired before Instagram fetched it. Try again.",
  2207026: "Instagram cannot use this video. Use an H.264/AAC MP4, 3 to 90 seconds long.",
  2207042: "This Instagram account reached its daily publishing limit. Try again tomorrow.",
};

export function parseRetryAfter(value: string | null | undefined): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : undefined;
}

/** Builds a ProviderError from a failed response. `label` is the platform name shown to people. */
export function toProviderError(family: ProviderFamily, label: string, status: number, body: unknown, retryAfter?: string | null): ProviderError {
  const retryAfterMs = parseRetryAfter(retryAfter);
  if (family === "meta") {
    const error = (body as MetaBody | null)?.error;
    const code = error?.code;
    const subcode = error?.error_subcode;
    if (subcode && instagramMediaMessages[subcode]) {
      return new ProviderError(instagramMediaMessages[subcode], subcode === 2207042 ? "rate_limit" : "invalid", { status, code: subcode });
    }
    if (code !== undefined && metaReconnectCodes.has(code)) {
      return new ProviderError(`The ${label} login expired or was removed. Reconnect it in Connected accounts.`, "auth", { status, code, reconnect: true });
    }
    if (code !== undefined && metaRateLimitCodes.has(code)) {
      return new ProviderError(`${label} rate limit reached. Wait a while before trying again.`, "rate_limit", { status, code, retryAfterMs });
    }
    if (code === 10 || (code !== undefined && code >= 200 && code <= 299)) {
      return new ProviderError(`Postlane is missing a ${label} permission. Reconnect and allow every requested permission.`, "permission", { status, code });
    }
    if (code === 100 && /permission/i.test(error?.message ?? "")) {
      return new ProviderError(`${label} has not given the portal permission to post here (${error?.message}). In the Meta app, add pages_manage_posts under the Pages use case, then press Connect with Facebook & Instagram again and allow everything.`, "permission", { status, code });
    }
    if (code === 368) return new ProviderError(`${label} temporarily blocked this action. Check the account in ${label} for warnings.`, "permission", { status, code });
    if (error?.is_transient || code === 1 || code === 2 || status >= 500) {
      return new ProviderError(`${label} is having a temporary problem. Try again in a few minutes.`, "unavailable", { status, code, retryAfterMs });
    }
    if (error) return new ProviderError(error.error_user_msg || `${label} rejected the request: ${error.message ?? `code ${code}`}.`, statusKind(status), { status, code });
  } else if (family === "linkedin") {
    const error = body as LinkedInBody | null;
    const code = error?.code ?? error?.error;
    if (status === 401 || code === "invalid_grant" || /ACCESS_TOKEN/.test(code ?? "")) {
      return new ProviderError(`The ${label} login expired or was removed. Reconnect it in Connected accounts.`, "auth", { status, code, reconnect: true });
    }
    if (status === 429) return new ProviderError(`${label} rate limit reached. Wait a while before trying again.`, "rate_limit", { status, code, retryAfterMs });
    if (status === 403) {
      return new ProviderError(`${label} refused this. Reconnect and allow every requested permission${error?.message ? ` (${error.message})` : ""}.`, "permission", { status, code });
    }
    if (status >= 500) return new ProviderError(`${label} is having a temporary problem. Try again in a few minutes.`, "unavailable", { status, code, retryAfterMs });
    const message = error?.message ?? error?.error_description;
    if (message) return new ProviderError(`${label} rejected the request: ${message}`, statusKind(status), { status, code });
  } else {
    const raw = (body as GoogleBody | null)?.error;
    // OAuth token endpoint: { error: "invalid_grant", error_description }
    if (raw === "invalid_grant") {
      return new ProviderError(`The ${label} login expired or was removed. Reconnect it in Connected accounts.`, "auth", { status, code: raw, reconnect: true });
    }
    const error = typeof raw === "object" ? raw : undefined;
    const reason = error?.errors?.[0]?.reason;
    if (reason === "quotaExceeded" || reason === "dailyLimitExceeded") {
      return new ProviderError(`${label} API daily quota is used up. It resets at midnight Pacific time (1:30 PM IST).`, "rate_limit", { status, code: reason, retryAfterMs });
    }
    if (reason === "uploadLimitExceeded") return new ProviderError(`This ${label} channel reached its daily upload limit. Try again tomorrow.`, "rate_limit", { status, code: reason });
    if (reason === "rateLimitExceeded" || reason === "userRateLimitExceeded" || status === 429) {
      return new ProviderError(`${label} rate limit reached. Wait a while before trying again.`, "rate_limit", { status, code: reason, retryAfterMs });
    }
    if (reason === "youtubeSignupRequired") return new ProviderError("This Google account has no YouTube channel. Create one, then reconnect.", "invalid", { status, code: reason });
    if (reason === "forbidden" || reason === "insufficientPermissions" || status === 403) {
      return new ProviderError(`Postlane is missing a ${label} permission. Reconnect and allow every requested permission.`, "permission", { status, code: reason });
    }
    if (status >= 500 || reason === "backendError") {
      return new ProviderError(`${label} is having a temporary problem. Try again in a few minutes.`, "unavailable", { status, code: reason, retryAfterMs });
    }
    if (error?.message) return new ProviderError(`${label}: ${error.message}`, statusKind(status), { status, code: reason });
    if (typeof raw === "string") return new ProviderError(`${label} rejected the request: ${(body as GoogleBody).error_description ?? raw}.`, statusKind(status), { status, code: raw });
  }
  const kind = statusKind(status);
  const messages: Record<ProviderErrorKind, string> = {
    auth: `The ${label} login is no longer valid. Reconnect it in Connected accounts.`,
    permission: `${label} refused access. Reconnect and allow every requested permission.`,
    rate_limit: `${label} rate limit reached. Wait a while before trying again.`,
    unavailable: `${label} is having a temporary problem. Try again in a few minutes.`,
    invalid: `${label} rejected the request (HTTP ${status}).`,
  };
  return new ProviderError(messages[kind], kind, { status, retryAfterMs });
}

function statusKind(status: number): ProviderErrorKind {
  if (status === 401) return "auth";
  if (status === 403) return "permission";
  if (status === 429) return "rate_limit";
  if (status >= 500) return "unavailable";
  return "invalid";
}

type CallOptions = RequestInit & {
  family: ProviderFamily;
  label: string;
  /** Only for requests that are safe to repeat (reads). Never retry a publish: it could post twice. */
  retry?: boolean;
  timeoutMs?: number;
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * fetch for provider APIs: timeout, JSON parsing, typed errors, and for safe requests up to
 * two retries on network errors, 5xx and short rate limits, with backoff that honours Retry-After.
 */
export async function callProvider<T>(url: string | URL, options: CallOptions): Promise<{ data: T; response: Response }> {
  const { family, label, retry = false, timeoutMs = 15_000, ...init } = options;
  const attempts = retry ? 3 : 1;
  for (let attempt = 1; ; attempt++) {
    let error: ProviderError;
    try {
      const response = await fetch(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(timeoutMs), ...init });
      const text = await response.text();
      let data: unknown = {};
      try { data = text ? JSON.parse(text) : {}; } catch { /* Non-JSON body: treat as empty. */ }
      const bodyError = (data as { error?: unknown } | null)?.error;
      if (response.ok && !bodyError) return { data: data as T, response };
      error = toProviderError(family, label, response.status, data, response.headers.get("retry-after"));
    } catch (cause) {
      if (cause instanceof ProviderError) throw cause;
      const timedOut = cause instanceof Error && (cause.name === "TimeoutError" || cause.name === "AbortError");
      error = new ProviderError(timedOut ? `${label} did not respond in time.` : `Could not reach ${label}. Check the server's internet connection.`, "unavailable");
    }
    const wait = error.options.retryAfterMs ?? 500 * 2 ** (attempt - 1);
    const retryable = error.kind === "unavailable" || (error.kind === "rate_limit" && error.options.status === 429);
    if (attempt >= attempts || !retryable || wait > 10_000) throw error;
    await sleep(wait);
  }
}
