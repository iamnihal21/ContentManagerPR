import assert from "node:assert/strict";
import test from "node:test";
import { postInputSchema } from "./post-schema.ts";

const validPost = {
  projectId: "2d6e0d2f-5f62-4df4-a476-71aa435aa001",
  content: "A production test post",
  socialAccountIds: ["62361a86-d1a3-4c36-96c9-87342185aa02"],
  action: "publish" as const,
};

test("accepts a valid immediate post", () => {
  assert.equal(postInputSchema.safeParse(validPost).success, true);
});

test("rejects an empty post and missing targets", () => {
  const result = postInputSchema.safeParse({ ...validPost, content: "", socialAccountIds: [] });
  assert.equal(result.success, false);
});

test("requires a future instant for a scheduled media-only post", () => {
  const post = { ...validPost, content: "", mediaId: validPost.projectId, action: "schedule" };
  assert.equal(postInputSchema.safeParse(post).success, false);
  assert.equal(postInputSchema.safeParse({ ...post, scheduledFor: new Date(Date.now() - 60_000).toISOString() }).success, false);
  assert.equal(postInputSchema.safeParse({ ...post, scheduledFor: new Date(Date.now() + 60_000).toISOString() }).success, true);
});

test("a post can go to many accounts at once, up to 50", () => {
  const ids = (count: number) => Array.from({ length: count }, (_, index) => `62361a86-d1a3-4c36-96c9-${String(index).padStart(12, "0")}`);
  assert.equal(postInputSchema.safeParse({ ...validPost, socialAccountIds: ids(50) }).success, true);
  assert.equal(postInputSchema.safeParse({ ...validPost, socialAccountIds: ids(51) }).success, false);
});
