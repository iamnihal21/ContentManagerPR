import assert from "node:assert/strict";
import test from "node:test";
import { linkedinCommentary, publishLinkedInPost } from "./linkedin.ts";
import { ProviderError } from "../provider-errors.ts";

type Call = [string, RequestInit];
const calls = (mock: { mock: { calls: { arguments: unknown[] }[] } }) => mock.mock.calls.map(({ arguments: args }) => args as unknown as Call);

test("escapes LinkedIn's reserved characters and turns #words into hashtags", () => {
  assert.equal(linkedinCommentary("Price (per sq ft) up 20% *today*"), "Price \\(per sq ft\\) up 20% \\*today\\*");
  assert.equal(linkedinCommentary("Big news.\n\n#RealEstate #Mumbai"), "Big news.\n\n{hashtag|\\#|RealEstate} {hashtag|\\#|Mumbai}");
  assert.equal(linkedinCommentary("Flat #2 at A&#39;s"), "Flat {hashtag|\\#|2} at A&\\#39;s");
  assert.equal(linkedinCommentary("mail@site.com"), "mail\\@site.com");
});

test("posts text as the member, with LinkedIn's version headers, and returns the post URN", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 201, headers: { "x-restli-id": "urn:li:share:7" } }));
  const id = await publishLinkedInPost({ author: "urn:li:person:abc123", token: "member-token", content: "Hello #India" });
  assert.equal(id, "urn:li:share:7");
  const [[url, request]] = calls(fetch);
  assert.equal(url, "https://api.linkedin.com/rest/posts");
  const headers = new Headers(request.headers);
  assert.equal(headers.get("Authorization"), "Bearer member-token");
  assert.match(headers.get("Linkedin-Version") ?? "", /^\d{6}$/);
  assert.equal(headers.get("X-Restli-Protocol-Version"), "2.0.0");
  const body = JSON.parse(request.body as string);
  assert.equal(body.author, "urn:li:person:abc123");
  assert.equal(body.commentary, "Hello {hashtag|\\#|India}");
  assert.equal(body.lifecycleState, "PUBLISHED");
  assert.equal(body.content, undefined);
});

test("uploads a video in parts with its thumbnail, waits for processing, then posts it", async (t) => {
  const film = new Uint8Array(10).map((_, index) => index);
  const responses: Record<string, () => Response> = {
    "https://b2.example/video.mp4": () => new Response(film),
    "https://b2.example/thumb.jpg": () => new Response(new Uint8Array([9, 9])),
    "https://api.linkedin.com/rest/videos?action=initializeUpload": () => Response.json({ value: {
      video: "urn:li:video:V1", uploadToken: "", thumbnailUploadUrl: "https://upload.example/thumb",
      uploadInstructions: [{ uploadUrl: "https://upload.example/p1", firstByte: 0, lastByte: 5 }, { uploadUrl: "https://upload.example/p2", firstByte: 6, lastByte: 9 }],
    } }),
    "https://upload.example/p1": () => new Response(null, { headers: { etag: "e1" } }),
    "https://upload.example/p2": () => new Response(null, { headers: { etag: "e2" } }),
    "https://upload.example/thumb": () => new Response(null, { status: 201 }),
    "https://api.linkedin.com/rest/videos?action=finalizeUpload": () => new Response(null, { status: 200 }),
    "https://api.linkedin.com/rest/videos/urn%3Ali%3Avideo%3AV1": () => Response.json({ status: "AVAILABLE" }),
    "https://api.linkedin.com/rest/posts": () => new Response(null, { status: 201, headers: { "x-restli-id": "urn:li:ugcPost:9" } }),
  };
  const fetch = t.mock.method(globalThis, "fetch", async (url: string) => {
    const reply = responses[String(url)];
    if (!reply) throw new Error(`Unexpected request to ${url}`);
    return reply();
  });

  const id = await publishLinkedInPost({ author: "urn:li:organization:42", token: "page-token", content: "Story",
    media: { type: "video/mp4", url: "https://b2.example/video.mp4", cover: "https://b2.example/thumb.jpg" } });
  assert.equal(id, "urn:li:ugcPost:9");

  const sent = calls(fetch);
  const find = (url: string) => sent.find(([address]) => address === url)?.[1];
  const init = JSON.parse(find("https://api.linkedin.com/rest/videos?action=initializeUpload")!.body as string);
  assert.deepEqual(init.initializeUploadRequest, { owner: "urn:li:organization:42", fileSizeBytes: 10, uploadCaptions: false, uploadThumbnail: true });
  assert.deepEqual([...(find("https://upload.example/p1")!.body as Uint8Array)], [0, 1, 2, 3, 4, 5]);
  assert.deepEqual([...(find("https://upload.example/p2")!.body as Uint8Array)], [6, 7, 8, 9]);
  assert.equal(new Headers(find("https://upload.example/thumb")!.headers).get("media-type-family"), "STILLIMAGE");
  const finish = JSON.parse(find("https://api.linkedin.com/rest/videos?action=finalizeUpload")!.body as string);
  assert.deepEqual(finish.finalizeUploadRequest, { video: "urn:li:video:V1", uploadToken: "", uploadedPartIds: ["e1", "e2"] });
  const post = JSON.parse(find("https://api.linkedin.com/rest/posts")!.body as string);
  assert.deepEqual(post.content, { media: { id: "urn:li:video:V1" } });
  // The post goes out only after the video is processed.
  const order = sent.map(([address]) => address);
  assert.ok(order.indexOf("https://api.linkedin.com/rest/videos?action=finalizeUpload") < order.indexOf("https://api.linkedin.com/rest/posts"));
});

test("an expired LinkedIn login asks to reconnect", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ status: 401, code: "EXPIRED_ACCESS_TOKEN", message: "The token used in the request has expired" }, { status: 401 }));
  await assert.rejects(publishLinkedInPost({ author: "urn:li:person:abc", token: "old", content: "Hi" }),
    (error: unknown) => error instanceof ProviderError && error.reconnect && /Reconnect/.test(error.message));
});

test("refuses an account ID that is not a LinkedIn member or page", async () => {
  await assert.rejects(publishLinkedInPost({ author: "12345", token: "t", content: "Hi" }), /Reconnect this LinkedIn account/);
});
