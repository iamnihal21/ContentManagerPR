import assert from "node:assert/strict";
import test from "node:test";
import { sortClaudeFiles } from "./files.ts";
import { parseDelivery, studioMaxFile, studioMaxPoster, uploadPath, uploadSizesSchema } from "./schema.ts";
import { presignS3 } from "./sigv4.ts";
import { hashConnectorKey, newConnectorKey, readConnectorKey } from "./token.ts";

const delivery = {
  title: "Ahmedabad: 97,000 families for 7,825 homes",
  posts: { instagram: "97,000 applications, 7,825 homes.", youtube: { title: "97,000 families, 7,825 homes", description: "#Shorts" }, linkedin: "l", x: "x", threads: "t" },
  claims: [{ fact: "7,825 homes", source: "AMC", link: "https://example.org", date: "2026-12-28" }],
  confirm: ["Check the 97,000 figure"], score: 91, look: 2, seconds: 88.3, screens: 34, longest: 2.9, voiceTakes: 1, brand: "ps",
};

test("connector keys: new, hashed, and anything else ignored", () => {
  const key = newConnectorKey();
  assert.match(key, /^pcc_[A-Za-z0-9_-]{43}$/);
  assert.equal(readConnectorKey(key), key);
  assert.notEqual(newConnectorKey(), key);
  assert.equal(hashConnectorKey(key).length, 64);
  for (const bad of [null, undefined, "", "pcc_short", `pcw_${key.slice(4)}`, `${key}x`, `${key.slice(0, -1)}/`]) assert.equal(readConnectorKey(bad), null);
});

test("a delivery.json from the Project is read, with older spellings accepted", () => {
  const read = parseDelivery(delivery);
  assert.ok("delivery" in read);
  assert.equal(read.delivery.posts.youtube.title, "97,000 families, 7,825 homes");
  assert.equal(read.delivery.voiceTakes, 1);

  const older = parseDelivery({ ...delivery, score: "91/100", seconds: "88.3", voiceTakes: undefined, voice_takes: 2, log_line: "29 Dec | AMC homes", brand: "PropShort" });
  assert.ok("delivery" in older);
  assert.equal(older.delivery.score, 91);
  assert.equal(older.delivery.seconds, 88.3);
  assert.equal(older.delivery.voiceTakes, 2);
  assert.equal(older.delivery.logLine, "29 Dec | AMC homes");
  assert.equal(older.delivery.brand, "ps");
});

test("a delivery without the essentials says what is missing", () => {
  const noCaption = parseDelivery({ ...delivery, posts: { ...delivery.posts, instagram: "" } });
  assert.ok("error" in noCaption);
  assert.match(noCaption.error, /Instagram and Facebook caption/);
  const noTitle = parseDelivery({ ...delivery, title: "" });
  assert.ok("error" in noTitle && /title/.test(noTitle.error));
  assert.ok("error" in parseDelivery("not an object"));
  assert.ok("error" in parseDelivery({ ...delivery, voiceTakes: 3 }));
  assert.ok("error" in parseDelivery({ ...delivery, posts: { ...delivery.posts, x: "x".repeat(281) } }));
});

test("uploads: any size up to 300 MB, as made, one folder per upload", () => {
  assert.ok(uploadSizesSchema.safeParse({ video: 76_000_000, clean: 76_000_000, poster: 900_000 }).success);
  assert.equal(uploadSizesSchema.safeParse({ video: studioMaxFile + 1 }).success, false);
  assert.match(uploadSizesSchema.safeParse({ video: studioMaxFile + 1 }).error?.issues[0]?.message ?? "", /300 MB.*Instagram/);
  assert.equal(uploadSizesSchema.safeParse({ video: 1000, poster: studioMaxPoster + 1 }).success, false);
  // Every video needs its thumbnail, at most 2 MB (YouTube's limit).
  assert.match(uploadSizesSchema.safeParse({ video: 1000 }).error?.issues[0]?.message ?? "", /thumbnail is missing/);
  assert.match(uploadSizesSchema.safeParse({ video: 1000, poster: 3 * 1024 * 1024 }).error?.issues[0]?.message ?? "", /2 MB/);
  assert.ok(uploadSizesSchema.safeParse({ video: 1000, poster: 2 * 1024 * 1024 }).success);
  assert.equal(uploadSizesSchema.safeParse({ clean: 10 }).success, false);
  assert.equal(uploadPath("ws", "u1", "video"), "ws/u1/video.mp4");
  assert.equal(uploadPath("ws", "u1", "poster"), "ws/u1/poster.jpg");
});

test("signed storage links match AWS's own Signature Version 4 example", () => {
  const url = presignS3({ method: "GET", host: "examplebucket.s3.amazonaws.com", path: "/test.txt", region: "us-east-1",
    keyId: "AKIAIOSFODNN7EXAMPLE", secret: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY", expires: 86400, now: new Date("2013-05-24T00:00:00Z") });
  assert.equal(url, "https://examplebucket.s3.amazonaws.com/test.txt?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=AKIAIOSFODNN7EXAMPLE%2F20130524%2Fus-east-1%2Fs3%2Faws4_request&X-Amz-Date=20130524T000000Z&X-Amz-Expires=86400&X-Amz-SignedHeaders=host&X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404");
  const b2 = presignS3({ method: "PUT", host: "s3.us-west-004.backblazeb2.com", path: "/propshort-videos/ws/u 1/video.mp4", region: "us-west-004", keyId: "k", secret: "s", expires: 7200, now: new Date("2026-12-30T10:00:00Z") });
  assert.match(b2, /^https:\/\/s3\.us-west-004\.backblazeb2\.com\/propshort-videos\/ws\/u%201\/video\.mp4\?X-Amz-Algorithm=AWS4-HMAC-SHA256&/);
  assert.match(b2, /X-Amz-Expires=7200&/);
});

test("dropped files are sorted by name, and the original (biggest) film wins", () => {
  const mb = 1024 * 1024, file = (name: string, size: number) => ({ name, size: size * mb });
  const sorted = sortClaudeFiles([file("final.mp4", 73), file("final_50mb.mp4", 44), file("final_no_music.mp4", 73), file("poster.jpg", 1), file("watch_1.jpg", 1), file("delivery.json", 0.01)], studioMaxFile);
  assert.equal(sorted.video?.name, "final.mp4");
  assert.equal(sorted.clean?.name, "final_no_music.mp4");
  assert.deepEqual(sorted.tooBig, []);
  assert.equal(sorted.poster?.name, "poster.jpg");
  assert.equal(sorted.delivery?.name, "delivery.json");
  assert.deepEqual(sorted.ignored.map((entry) => entry.name), ["final_50mb.mp4", "watch_1.jpg"]);

  const thumbs = sortClaudeFiles([file("final.mp4", 73), file("watch_1.jpg", 1), file("poster.jpg", 1), file("thumbnail.jpg", 1)], studioMaxFile);
  assert.equal(thumbs.poster?.name, "thumbnail.jpg");
  assert.equal(sortClaudeFiles([file("final.mp4", 73), file("watch_1.jpg", 1)], studioMaxFile).poster, undefined);

  const small = sortClaudeFiles([file("reel.mp4", 30), file("reel_clean.mp4", 30), file("notes.json", 0.01)], studioMaxFile);
  assert.equal(small.video?.name, "reel.mp4");
  assert.equal(small.clean?.name, "reel_clean.mp4");
  assert.equal(small.delivery?.name, "notes.json");
  assert.deepEqual(sortClaudeFiles([file("final.mp4", 301)], studioMaxFile).tooBig.map((entry) => entry.name), ["final.mp4"]);
});
