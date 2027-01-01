import assert from "node:assert/strict";
import test from "node:test";
import { publishSocialPost } from "./social.ts";

test("publishes a Facebook Page photo using the page token", async (t) => {
  const call = t.mock.method(globalThis, "fetch", async () => Response.json({ id: "photo", post_id: "page_post" }));
  const result = await publishSocialPost({
    platform: "facebook", accountId: "page", token: "page-token", content: "Caption",
    media: { type: "image/png", url: "https://example.org/photo" },
  });
  assert.equal(result, "page_post");
  const [[url, request]] = call.mock.calls.map(({ arguments: args }) => args as unknown as [string, RequestInit]);
  assert.match(url, /\/page\/photos$/);
  assert.equal(new Headers(request.headers).get("Authorization"), "Bearer page-token");
  assert.equal((request.body as URLSearchParams).get("url"), "https://example.org/photo");
});

test("creates, checks and publishes an Instagram Reel container", async (t) => {
  const payloads = [{ id: "container" }, { status_code: "FINISHED" }, { id: "reel" }];
  const call = t.mock.method(globalThis, "fetch", async () => Response.json(payloads.shift()));
  assert.equal(await publishSocialPost({
    platform: "instagram", accountId: "ig", token: "page-token", content: "Caption",
    media: { type: "video/mp4", url: "https://example.org/clip" },
  }), "reel");
  const calls = call.mock.calls.map(({ arguments: args }) => args as unknown as [string, RequestInit]);
  assert.match(calls[0][0], /\/ig\/media$/);
  assert.equal((calls[0][1].body as URLSearchParams).get("media_type"), "REELS");
  assert.match(calls[1][0], /\/container\?fields=status_code$/);
  assert.match(calls[2][0], /\/ig\/media_publish$/);
  assert.equal((calls[2][1].body as URLSearchParams).get("creation_id"), "container");
});

test("an Inbox Reel gets its thumbnail as the Instagram cover", async (t) => {
  const payloads = [{ id: "container" }, { status_code: "FINISHED" }, { id: "reel" }];
  const call = t.mock.method(globalThis, "fetch", async () => Response.json(payloads.shift()));
  await publishSocialPost({
    platform: "instagram", accountId: "ig", token: "page-token", content: "Caption",
    media: { type: "video/mp4", url: "https://example.org/clip", cover: "https://example.org/thumb.jpg" },
  });
  const [[, request]] = call.mock.calls.map(({ arguments: args }) => args as unknown as [string, RequestInit]);
  assert.equal((request.body as URLSearchParams).get("cover_url"), "https://example.org/thumb.jpg");
});

test("a Facebook video gets its thumbnail uploaded next to the video link", async (t) => {
  const call = t.mock.method(globalThis, "fetch", async (url: string) =>
    url === "https://example.org/thumb.jpg" ? new Response(new Blob(["jpg"], { type: "image/jpeg" })) : Response.json({ id: "fbvideo" }));
  assert.equal(await publishSocialPost({
    platform: "facebook", accountId: "page", token: "page-token", content: "Caption",
    media: { type: "video/mp4", url: "https://example.org/clip", cover: "https://example.org/thumb.jpg" },
  }), "fbvideo");
  const calls = call.mock.calls.map(({ arguments: args }) => args as unknown as [string, RequestInit]);
  const [url, request] = calls[1];
  assert.match(url, /graph-video\.facebook\.com\/.*\/page\/videos$/);
  const form = request.body as FormData;
  assert.equal(form.get("file_url"), "https://example.org/clip");
  assert.equal(form.get("description"), "Caption");
  assert.ok(form.get("thumb") instanceof Blob);
  assert.equal(new Headers(request.headers).get("Content-Type"), null);
});

test("a Facebook video still posts when its thumbnail cannot be read", async (t) => {
  const call = t.mock.method(globalThis, "fetch", async (url: string) =>
    url === "https://example.org/thumb.jpg" ? new Response("gone", { status: 404 }) : Response.json({ id: "fbvideo" }));
  assert.equal(await publishSocialPost({
    platform: "facebook", accountId: "page", token: "page-token", content: "Caption",
    media: { type: "video/mp4", url: "https://example.org/clip", cover: "https://example.org/thumb.jpg" },
  }), "fbvideo");
  const [, request] = call.mock.calls.map(({ arguments: args }) => args as unknown as [string, RequestInit])[1];
  assert.equal((request.body as URLSearchParams).get("file_url"), "https://example.org/clip");
});
