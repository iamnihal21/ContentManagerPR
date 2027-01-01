import assert from "node:assert/strict";
import test from "node:test";
import { callProvider, ProviderError, toProviderError } from "./provider-errors.ts";

test("classifies Meta errors by code", () => {
  const expired = toProviderError("meta", "Facebook", 400, { error: { code: 190, message: "Error validating access token" } });
  assert.equal(expired.kind, "auth");
  assert.equal(expired.reconnect, true);
  assert.equal(toProviderError("meta", "Instagram", 400, { error: { code: 4 } }).kind, "rate_limit");
  assert.equal(toProviderError("meta", "Facebook", 400, { error: { code: 80001 } }).kind, "rate_limit");
  assert.equal(toProviderError("meta", "Facebook", 403, { error: { code: 200 } }).kind, "permission");
  const limit = toProviderError("meta", "Instagram", 400, { error: { code: 9, error_subcode: 2207042 } });
  assert.equal(limit.kind, "rate_limit");
  assert.match(limit.message, /daily publishing limit/);
  assert.match(toProviderError("meta", "Instagram", 400, { error: { code: 352, error_subcode: 2207026 } }).message, /H\.264/);
  assert.equal(toProviderError("meta", "Facebook", 500, { error: { code: 2, is_transient: true } }).kind, "unavailable");
});

test("classifies Google errors by reason", () => {
  const quota = toProviderError("google", "YouTube", 403, { error: { code: 403, errors: [{ reason: "quotaExceeded" }] } });
  assert.equal(quota.kind, "rate_limit");
  assert.match(quota.message, /quota/);
  const revoked = toProviderError("google", "YouTube", 400, { error: "invalid_grant", error_description: "Token has been expired or revoked." });
  assert.equal(revoked.reconnect, true);
  assert.equal(toProviderError("google", "YouTube", 403, { error: { errors: [{ reason: "insufficientPermissions" }] } }).kind, "permission");
  assert.equal(toProviderError("google", "YouTube", 503, {}).kind, "unavailable");
  assert.equal(toProviderError("google", "YouTube", 429, {}, "2").options.retryAfterMs, 2000);
});

test("retries safe requests on 5xx, then succeeds", async (t) => {
  const replies = [new Response("{}", { status: 503 }), Response.json({ ok: 1 })];
  const call = t.mock.method(globalThis, "fetch", async () => replies.shift()!);
  const { data } = await callProvider<{ ok: number }>("https://example.test", { family: "google", label: "YouTube", retry: true });
  assert.equal(data.ok, 1);
  assert.equal(call.mock.callCount(), 2);
});

test("never retries a publish request", async (t) => {
  const call = t.mock.method(globalThis, "fetch", async () => new Response("{}", { status: 503 }));
  await assert.rejects(callProvider("https://example.test", { family: "meta", label: "Facebook", method: "POST" }), ProviderError);
  assert.equal(call.mock.callCount(), 1);
});

test("does not retry a long daily quota error", async (t) => {
  const call = t.mock.method(globalThis, "fetch", async () => Response.json({ error: { errors: [{ reason: "quotaExceeded" }] } }, { status: 403 }));
  await assert.rejects(callProvider("https://example.test", { family: "google", label: "YouTube", retry: true }), /quota/);
  assert.equal(call.mock.callCount(), 1);
});

test("treats a 200 with an error body as a failure", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ error: { code: 190 } }));
  await assert.rejects(callProvider("https://example.test", { family: "meta", label: "Facebook" }), (error: ProviderError) => error.reconnect);
});

test("Facebook's (#100) No permission says which permission to add and to reconnect", () => {
  const error = toProviderError("meta", "Facebook", 403, { error: { code: 100, message: "(#100) No permission to publish the video" } });
  assert.equal(error.kind, "permission");
  assert.match(error.message, /pages_manage_posts/);
  assert.match(error.message, /Connect with Facebook & Instagram again/);
});
