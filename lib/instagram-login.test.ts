import assert from "node:assert/strict";
import test from "node:test";
import { fetchPlatformPostMetrics } from "./analytics-providers.ts";
import { publishSocialPost } from "./publishing/social.ts";
import { discoverSocialAccounts } from "./social/discovery.ts";
import { refreshInstagramToken } from "./social/instagram.ts";
import { createAuthorizationRequest, exchangeAuthorizationCode } from "./social/oauth.ts";
import { getProviderCredentials, socialProviderIds } from "./social/providers.ts";

process.env.INSTAGRAM_CLIENT_ID = "ig-app";
process.env.INSTAGRAM_CLIENT_SECRET = "ig-secret";
process.env.META_CLIENT_ID = "meta-app";
process.env.META_CLIENT_SECRET = "meta-secret";

type Call = { url: URL; init?: RequestInit };
function mockFetch(t: test.TestContext, replies: ((call: Call) => Response)[]) {
  const calls: Call[] = [];
  t.mock.method(globalThis, "fetch", async (input: string | URL, init?: RequestInit) => {
    const call = { url: new URL(String(input)), init };
    calls.push(call);
    const reply = replies[calls.length - 1];
    assert.ok(reply, `unexpected request ${call.url}`);
    return reply(call);
  });
  return calls;
}

test("the three Facebook and Instagram options are offered side by side", () => {
  assert.deepEqual(socialProviderIds.slice(0, 3), ["meta", "instagram", "facebook"]);
  assert.equal(getProviderCredentials("facebook").clientId, "meta-app", "Facebook Pages only reuses the Meta app");
  assert.equal(getProviderCredentials("instagram").clientId, "ig-app", "Instagram uses its own app ID");
});

test("Instagram login asks for business scopes and always shows the sign-in screen", async () => {
  const { authorizationUrl } = await createAuthorizationRequest("instagram", "https://app.test/api/oauth/instagram/callback", "w", "u");
  assert.equal(authorizationUrl.origin + authorizationUrl.pathname, "https://www.instagram.com/oauth/authorize");
  assert.equal(authorizationUrl.searchParams.get("client_id"), "ig-app");
  assert.equal(authorizationUrl.searchParams.get("scope"), "instagram_business_basic,instagram_business_content_publish,instagram_business_manage_insights");
  assert.equal(authorizationUrl.searchParams.get("force_reauth"), "true", "Connect another must not reuse the open Instagram session");
});

test("Facebook Pages only asks for Page permissions and no Instagram ones", async () => {
  const { authorizationUrl } = await createAuthorizationRequest("facebook", "https://app.test/api/oauth/facebook/callback", "w", "u");
  assert.match(authorizationUrl.pathname, /^\/v\d+\.\d+\/dialog\/oauth$/);
  assert.equal(authorizationUrl.searchParams.get("client_id"), "meta-app");
  assert.ok(!authorizationUrl.searchParams.get("scope")!.includes("instagram"));
});

test("Instagram code exchange unwraps the data array and swaps for a 60-day token", async (t) => {
  const calls = mockFetch(t, [
    () => Response.json({ data: [{ access_token: "short", user_id: "123", permissions: "instagram_business_basic,instagram_business_content_publish" }] }),
    () => Response.json({ access_token: "long", token_type: "bearer", expires_in: 5183944 }),
  ]);
  const tokens = await exchangeAuthorizationCode("instagram", "the-code", "https://app.test/cb");
  assert.equal(calls[0].url.href, "https://api.instagram.com/oauth/access_token");
  assert.equal(calls[0].init?.method, "POST");
  const form = calls[0].init?.body as FormData;
  assert.equal(form.get("code"), "the-code");
  assert.equal(form.get("client_secret"), "ig-secret");
  assert.equal(form.get("grant_type"), "authorization_code");
  assert.equal(calls[1].url.origin + calls[1].url.pathname, "https://graph.instagram.com/access_token");
  assert.equal(calls[1].url.searchParams.get("grant_type"), "ig_exchange_token");
  assert.equal(calls[1].url.searchParams.get("access_token"), "short");
  assert.deepEqual(tokens, { accessToken: "long", expiresIn: 5183944, scopes: ["instagram_business_basic", "instagram_business_content_publish"] });
});

test("a rejected Instagram code reports Instagram's message and never asks for a long-lived token", async (t) => {
  mockFetch(t, [() => Response.json({ error_type: "OAuthException", code: 400, error_message: "Matching code was not found or was already used" }, { status: 400 })]);
  await assert.rejects(exchangeAuthorizationCode("instagram", "used", "https://app.test/cb"), /already used/);
});

test("Facebook Pages login swaps the short token for a long-lived one", async (t) => {
  const calls = mockFetch(t, [
    () => Response.json({ access_token: "short-fb", expires_in: 3600 }),
    () => Response.json({ access_token: "long-fb", expires_in: 5184000 }),
  ]);
  const tokens = await exchangeAuthorizationCode("facebook", "c", "https://app.test/cb");
  assert.equal(calls[1].url.searchParams.get("grant_type"), "fb_exchange_token");
  assert.equal(calls[1].url.searchParams.get("fb_exchange_token"), "short-fb");
  assert.equal(tokens.accessToken, "long-fb");
  assert.equal(tokens.expiresIn, 5184000);
});

test("if the long-lived Facebook swap fails, the connection still completes with the original token", async (t) => {
  t.mock.method(console, "error", () => {});
  mockFetch(t, [() => Response.json({ access_token: "short-fb", expires_in: 3600 }), () => Response.json({ error: { code: 1 } }, { status: 400 })]);
  assert.equal((await exchangeAuthorizationCode("meta", "c", "https://app.test/cb")).accessToken, "short-fb");
});

test("Instagram discovery uses user_id, the ID that publishing needs, with or without a data wrapper", async (t) => {
  for (const body of [{ data: [{ user_id: "17841", username: "brand", account_type: "Business" }] }, { id: "app-scoped", user_id: 17841, username: "brand", name: "Brand" }]) {
    const calls = mockFetch(t, [() => Response.json(body)]);
    const [account] = await discoverSocialAccounts("instagram", "token");
    assert.equal(calls[0].url.origin, "https://graph.instagram.com");
    assert.equal(account.externalAccountId, "17841");
    assert.equal(account.platform, "instagram");
    t.mock.restoreAll();
  }
  mockFetch(t, [() => Response.json({ username: "no-id" })]);
  await assert.rejects(discoverSocialAccounts("instagram", "token"), /account ID/);
});

test("Facebook Pages discovery ignores linked Instagram accounts", async (t) => {
  mockFetch(t, [() => Response.json({ data: [
    { id: "p1", name: "Page One", access_token: "t1", instagram_business_account: { id: "ig1" } },
    { id: "p2", name: "Page Two", access_token: "t2" },
  ] })]);
  const accounts = await discoverSocialAccounts("facebook", "token");
  assert.deepEqual(accounts.map((account) => `${account.platform}:${account.externalAccountId}`), ["facebook:p1", "facebook:p2"]);
});

test("a directly connected Instagram account publishes through graph.instagram.com with JSON", async (t) => {
  const calls = mockFetch(t, [
    () => Response.json({ id: "container" }),
    () => Response.json({ status_code: "FINISHED" }),
    () => Response.json({ id: "media-1" }),
  ]);
  const id = await publishSocialPost({ platform: "instagram", accountId: "17841", token: "tok", content: "Hello",
    media: { type: "image/jpeg", url: "https://cdn.test/a.jpg" }, instagramLogin: true });
  assert.equal(id, "media-1");
  assert.deepEqual(calls.map(({ url }) => url.origin), Array(3).fill("https://graph.instagram.com"));
  assert.match(calls[0].url.pathname, /^\/v\d+\.\d+\/17841\/media$/);
  assert.equal(new Headers(calls[0].init?.headers).get("Content-Type"), "application/json");
  assert.deepEqual(JSON.parse(String(calls[0].init?.body)), { caption: "Hello", image_url: "https://cdn.test/a.jpg" });
  assert.deepEqual(JSON.parse(String(calls[2].init?.body)), { creation_id: "container" });
});

test("an Instagram account reached through a Facebook Page still publishes through graph.facebook.com", async (t) => {
  const calls = mockFetch(t, [() => Response.json({ id: "c" }), () => Response.json({ status_code: "FINISHED" }), () => Response.json({ id: "m" })]);
  await publishSocialPost({ platform: "instagram", accountId: "17841", token: "page-token", content: "Hi", media: { type: "image/jpeg", url: "https://cdn.test/a.jpg" } });
  assert.deepEqual(calls.map(({ url }) => url.origin), Array(3).fill("https://graph.facebook.com"));
});

test("analytics for a directly connected Instagram account read graph.instagram.com", async (t) => {
  const hosts: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: URL) => {
    hosts.push(url.origin);
    return url.pathname.endsWith("/insights") ? Response.json({ data: [{ name: "views", values: [{ value: 40 }] }] }) : Response.json({ like_count: 5, comments_count: 1 });
  });
  const metrics = await fetchPlatformPostMetrics("instagram", "media-1", "tok", "image/jpeg", true);
  assert.deepEqual(hosts, ["https://graph.instagram.com", "https://graph.instagram.com"]);
  assert.equal(metrics.views, 40);
  assert.equal(metrics.reactions, 5);
});

test("refreshing an Instagram token uses the documented grant", async (t) => {
  const calls = mockFetch(t, [() => Response.json({ access_token: "newer", expires_in: 5184000 })]);
  assert.deepEqual(await refreshInstagramToken("long"), { accessToken: "newer", expiresIn: 5184000 });
  assert.equal(calls[0].url.origin + calls[0].url.pathname, "https://graph.instagram.com/refresh_access_token");
  assert.equal(calls[0].url.searchParams.get("grant_type"), "ig_refresh_token");
});

// ---- Unified Login: the setup newer Meta apps are forced onto ----
function withUnified(t: test.TestContext) {
  process.env.INSTAGRAM_UNIFIED_CONFIG_ID = "cfg-123";
  t.after(() => { delete process.env.INSTAGRAM_UNIFIED_CONFIG_ID; });
}

test("Unified Login uses the Meta app ID and config_id, with no scope and no separate Instagram app", async (t) => {
  withUnified(t);
  assert.equal(getProviderCredentials("instagram").clientId, "meta-app");
  const { authorizationUrl } = await createAuthorizationRequest("instagram", "https://app.test/api/oauth/instagram/callback", "w", "u");
  assert.equal(authorizationUrl.origin + authorizationUrl.pathname, "https://www.facebook.com/dialog/oauth");
  assert.equal(authorizationUrl.searchParams.get("client_id"), "meta-app");
  assert.equal(authorizationUrl.searchParams.get("config_id"), "cfg-123");
  assert.equal(authorizationUrl.searchParams.get("response_type"), "code");
  assert.equal(authorizationUrl.searchParams.get("redirect_uri"), "https://app.test/api/oauth/instagram/callback");
  assert.equal(authorizationUrl.searchParams.has("scope"), false, "permissions come from the configuration");
  assert.equal(authorizationUrl.searchParams.get("prompt"), "login", "Connect another must show the sign-in");
});

test("without a config ID the Instagram card still uses the older Instagram Login", async () => {
  assert.equal(getProviderCredentials("instagram").clientId, "ig-app");
  const { authorizationUrl } = await createAuthorizationRequest("instagram", "https://app.test/cb", "w", "u");
  assert.equal(authorizationUrl.hostname, "www.instagram.com");
});

test("Unified code exchange is a GET with only client_id, client_secret and code, and keeps the business token", async (t) => {
  withUnified(t);
  const calls = mockFetch(t, [() => Response.json({ access_token: "suat", token_type: "bearer" })]);
  const tokens = await exchangeAuthorizationCode("instagram", "the-code", "https://app.test/cb");
  assert.equal(calls.length, 1, "no long-lived exchange: that step exists only for Instagram Login");
  assert.equal(calls[0].init?.method ?? "GET", "GET");
  assert.match(calls[0].url.pathname, /^\/v\d+\.\d+\/oauth\/access_token$/);
  assert.equal(calls[0].url.hostname, "graph.facebook.com");
  assert.deepEqual(Object.fromEntries(calls[0].url.searchParams), { client_id: "meta-app", client_secret: "meta-secret", code: "the-code" });
  assert.deepEqual(tokens, { accessToken: "suat", expiresIn: undefined, scopes: [] });
});

test("Unified code exchange keeps an expiry when Meta sends one", async (t) => {
  withUnified(t);
  mockFetch(t, [() => Response.json({ access_token: "suat", expires_in: 5184000 })]);
  assert.equal((await exchangeAuthorizationCode("instagram", "c", "https://app.test/cb")).expiresIn, 5184000);
});

test("Unified code exchange retries once with redirect_uri only if Meta asks for it", async (t) => {
  withUnified(t);
  const calls = mockFetch(t, [
    () => Response.json({ error: { message: "redirect_uri isn't identical to the one you used in the OAuth dialog request" } }, { status: 400 }),
    () => Response.json({ access_token: "suat" }),
  ]);
  assert.equal((await exchangeAuthorizationCode("instagram", "c", "https://app.test/cb")).accessToken, "suat");
  assert.equal(calls[0].url.searchParams.has("redirect_uri"), false);
  assert.equal(calls[1].url.searchParams.get("redirect_uri"), "https://app.test/cb");
});

test("a rejected Unified code reports Meta's message and does not retry for other errors", async (t) => {
  withUnified(t);
  const calls = mockFetch(t, [() => Response.json({ error: { message: "This authorization code has been used." } }, { status: 400 })]);
  await assert.rejects(exchangeAuthorizationCode("instagram", "used", "https://app.test/cb"), /has been used/);
  assert.equal(calls.length, 1);
});

test("Unified discovery lists every Instagram account the login was granted", async (t) => {
  withUnified(t);
  const calls = mockFetch(t, [() => Response.json({ data: [{ id: "17841400000000001", username: "shop_one" }, { id: 17841400000000002, username: "shop_two" }, { id: "17841400000000003" }] })]);
  const accounts = await discoverSocialAccounts("instagram", "suat");
  assert.equal(calls[0].url.hostname, "graph.facebook.com");
  assert.match(calls[0].url.pathname, /^\/v\d+\.\d+\/me\/assigned_instagram_accounts$/);
  assert.equal(calls[0].url.searchParams.get("fields"), "id,username");
  assert.equal(new Headers(calls[0].init?.headers).get("Authorization"), "Bearer suat");
  assert.deepEqual(accounts.map((account) => [account.platform, account.externalAccountId, account.displayName]), [
    ["instagram", "17841400000000001", "shop_one"], ["instagram", "17841400000000002", "shop_two"], ["instagram", "17841400000000003", "Instagram account"],
  ]);
  assert.ok(accounts.every((account) => (account.metadata as { login: string }).login === "unified"));
});

test("Unified accounts publish and read analytics on graph.facebook.com, other kinds keep their own host", async () => {
  const { instagramLoginKind } = await import("./social/instagram.ts");
  assert.equal(instagramLoginKind("instagram", { login: "unified" }), "unified");
  assert.equal(instagramLoginKind("instagram", { login: "instagram" }), "instagram");
  assert.equal(instagramLoginKind("instagram", null), "instagram", "connections made before the flag existed stay on Instagram Login");
  assert.equal(instagramLoginKind("meta", { facebook_page_id: "1" }), undefined);
  assert.equal(instagramLoginKind("facebook", {}), undefined);
});

test("Facebook login asks for business_management, or sends the Login for Business configuration instead of scopes", async () => {
  const redirect = "https://app.test/api/oauth/meta/callback";
  delete process.env.META_CONFIG_ID;
  delete process.env.META_PAGES_CONFIG_ID;
  try {
    const plain = (await createAuthorizationRequest("meta", redirect, "w", "u")).authorizationUrl;
    assert.ok(plain.searchParams.get("scope")?.split(",").includes("business_management"), "business-owned Pages need business_management");
    assert.equal(plain.searchParams.get("config_id"), null);
    assert.equal(plain.searchParams.get("auth_type"), "rerequest", "a reconnect must ask again for permissions missing the first time");

    process.env.META_CONFIG_ID = "cfg-all";
    const configured = (await createAuthorizationRequest("meta", redirect, "w", "u")).authorizationUrl;
    assert.equal(configured.searchParams.get("config_id"), "cfg-all");
    assert.equal(configured.searchParams.get("scope"), null, "Meta can reject a request that sends both");
    assert.equal((await createAuthorizationRequest("facebook", redirect, "w", "u")).authorizationUrl.searchParams.get("config_id"), "cfg-all", "Pages only shares it by default");

    process.env.META_PAGES_CONFIG_ID = "cfg-pages";
    assert.equal((await createAuthorizationRequest("facebook", redirect, "w", "u")).authorizationUrl.searchParams.get("config_id"), "cfg-pages");
  } finally {
    delete process.env.META_CONFIG_ID;
    delete process.env.META_PAGES_CONFIG_ID;
  }
});

test("a refused Facebook code logs Meta's own reason, and pasted spaces around the app keys are ignored", async (t) => {
  const previous = process.env.META_CLIENT_SECRET;
  process.env.META_CLIENT_SECRET = " meta-secret\n";
  try {
    const calls = mockFetch(t, [() => Response.json({ error: { message: "Error validating client secret.", type: "OAuthException", code: 1 } }, { status: 400 })]);
    await assert.rejects(exchangeAuthorizationCode("meta", "code", "https://app.test/api/oauth/meta/callback"), /Error validating client secret/);
    assert.equal(new URLSearchParams(String(calls[0].init?.body)).get("client_secret"), "meta-secret");
  } finally {
    process.env.META_CLIENT_SECRET = previous;
  }
});

test("OAuth return addresses use only the portal's origin, whatever is typed in NEXT_PUBLIC_APP_URL", async () => {
  const { oauthRedirectUri } = await import("./env.ts");
  for (const typed of ["https://contentmanagerpr.vercel.app", "https://contentmanagerpr.vercel.app/", " https://contentmanagerpr.vercel.app/accounts\n"]) {
    assert.equal(oauthRedirectUri(typed, "meta"), "https://contentmanagerpr.vercel.app/api/oauth/meta/callback");
  }
});
