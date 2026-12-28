import assert from "node:assert/strict";
import test from "node:test";
import { buildInsights, insightsCsv, parseRange, type InsightRow } from "./insights.ts";

const now = Date.parse("2026-12-07T12:00:00Z");
let id = 0;
const row = (publishedAt: string, metrics: InsightRow["metrics"], extra: Partial<InsightRow> = {}): InsightRow => ({
  targetId: `t${++id}`, postId: `p${id}`, title: null, content: `post ${id}`, platform: "instagram",
  accountName: "Account", publishedAt, metrics, ...extra,
});

test("splits the current and previous period and compares them", () => {
  const insights = buildInsights([
    row("2026-12-06T10:00:00Z", { views: 100, reactions: 8, comments: 2 }),
    row("2026-12-01T10:00:00Z", { views: 300, reactions: 20 }),
    row("2026-11-28T10:00:00Z", { views: 50, reactions: 5 }), // previous 7 days
    row("2026-10-01T10:00:00Z", { views: 9999, reactions: 9999 }), // too old for either
  ], 7, now);
  assert.equal(insights.summary.posts, 2);
  assert.equal(insights.summary.views, 400);
  assert.equal(insights.summary.engagement, 30);
  assert.equal(insights.summary.engagementPerPost, 15);
  assert.equal(insights.summary.engagementRate, 30 / 400);
  assert.equal(insights.previous.posts, 1);
  assert.equal(insights.previous.engagement, 5);
});

test("posts without metrics count as posts but not in averages", () => {
  const insights = buildInsights([row("2026-12-06T10:00:00Z", { views: 10, reactions: 4 }), row("2026-12-06T11:00:00Z", null)], 7, now);
  assert.equal(insights.summary.posts, 2);
  assert.equal(insights.summary.measuredPosts, 1);
  assert.equal(insights.summary.engagementPerPost, 4);
});

test("engagement rate only uses posts that reported views", () => {
  const insights = buildInsights([row("2026-12-06T10:00:00Z", { views: 100, reactions: 10 }), row("2026-12-06T11:00:00Z", { reactions: 90 })], 7, now);
  assert.equal(insights.summary.engagementRate, 0.1);
});

test("daily series has one bucket per day, ending today, in UTC", () => {
  const insights = buildInsights([row("2026-12-07T01:00:00Z", { reactions: 3 }), row("2026-12-01T23:59:00Z", { reactions: 1 })], 7, now);
  assert.equal(insights.daily.length, 7);
  assert.equal(insights.daily[0].date, "2026-12-01");
  assert.equal(insights.daily[6].date, "2026-12-07");
  assert.equal(insights.daily[0].engagement, 1);
  assert.equal(insights.daily[6].engagement, 3);
});

test("best day needs enough posts overall and at least two in the slot", () => {
  const tuesday = ["2026-12-01T13:00:00Z", "2026-11-24T13:30:00Z"].map((at) => row(at, { reactions: 50 }));
  const monday = ["2026-11-30T09:00:00Z", "2026-11-23T09:00:00Z"].map((at) => row(at, { reactions: 10 }));
  const sundayOnce = row("2026-12-06T21:00:00Z", { reactions: 500 }); // high but only one post
  const few = buildInsights([...tuesday, ...monday, sundayOnce], 28, now);
  assert.equal(few.weekdays.some((slot) => slot.best), false, "5 measured posts is below the minimum");
  const enough = buildInsights([...tuesday, ...monday, sundayOnce, row("2026-11-30T10:00:00Z", { reactions: 10 })], 28, now);
  assert.equal(enough.weekdays.find((slot) => slot.best)?.label, "Tuesday");
  assert.equal(enough.hours.find((slot) => slot.best)?.label, "12-16");
});

test("groups by post type and platform, best first", () => {
  const insights = buildInsights([
    row("2026-12-06T10:00:00Z", { reactions: 5 }, { mediaType: "image/jpeg" }),
    row("2026-12-06T10:00:00Z", { reactions: 30 }, { mediaType: "video/mp4", platform: "facebook" }),
    row("2026-12-06T10:00:00Z", { views: 10, reactions: 1 }, { platform: "youtube" }),
    row("2026-12-06T10:00:00Z", { reactions: 2 }, { platform: "linkedin" }),
  ], 7, now);
  assert.deepEqual(insights.postTypes.map((group) => group.key), ["Video", "Image", "Text"]);
  assert.equal(insights.platforms[0].key, "facebook");
});

test("top posts are ranked by engagement and capped at ten", () => {
  const rows = Array.from({ length: 12 }, (_, index) => row("2026-12-06T10:00:00Z", { reactions: index }));
  const top = buildInsights(rows, 7, now).topPosts;
  assert.equal(top.length, 10);
  assert.equal(top[0].engagement, 11);
});

test("ranges are today, 7 and 28 days; anything else falls back to 28", () => {
  assert.equal(parseRange("1"), 1);
  assert.equal(parseRange("7"), 7);
  assert.equal(parseRange("30"), 28);
  assert.equal(parseRange(undefined), 28);
});

test("today runs from midnight UTC and compares with yesterday up to the same time", () => {
  const insights = buildInsights([
    row("2026-12-07T00:30:00Z", { views: 100, reactions: 7, comments: 2, shares: 1 }),
    row("2026-12-06T23:59:00Z", { views: 999, reactions: 99 }), // yesterday, not today
    row("2026-12-06T11:00:00Z", { views: 50, reactions: 5 }), // yesterday before 12:00, previous period
    row("2026-12-06T13:00:00Z", { views: 70, reactions: 7 }), // yesterday after 12:00, not compared
  ], 1, now);
  assert.equal(insights.summary.posts, 1);
  assert.deepEqual([insights.summary.likes, insights.summary.comments, insights.summary.shares], [7, 2, 1]);
  assert.equal(insights.previous.posts, 1);
  assert.equal(insights.previous.views, 50);
  assert.equal(insights.daily.length, 1);
});

test("account table has one row per connected account, including quiet ones", () => {
  const insights = buildInsights([
    row("2026-12-06T10:00:00Z", { views: 500, reactions: 40, comments: 5 }, { accountId: "a1", accountName: "Brand IG" }),
    row("2026-12-05T10:00:00Z", { views: 300, reactions: 20 }, { accountId: "a1", accountName: "Brand IG" }),
    row("2026-12-06T10:00:00Z", { impressions: 900 }, { accountId: "a2", accountName: "Brand LI", platform: "linkedin" }),
  ], 7, now, [
    { id: "a1", name: "Brand IG", platform: "instagram" },
    { id: "a2", name: "Brand LI", platform: "linkedin" },
    { id: "a3", name: "Quiet Page", platform: "facebook" },
  ]);
  assert.deepEqual(insights.accounts.map((account) => account.name), ["Brand LI", "Brand IG", "Quiet Page"], "sorted by views");
  const ig = insights.accounts.find((account) => account.key === "a1")!;
  assert.deepEqual([ig.posts, ig.views, ig.likes, ig.comments], [2, 800, 60, 5]);
  const li = insights.accounts.find((account) => account.key === "a2")!;
  assert.equal(li.engagementPosts, 0, "LinkedIn without engagement shows a dash, not zero");
  assert.equal(insights.accounts.find((account) => account.key === "a3")!.posts, 0);
});

test("CSV export neutralises spreadsheet formulas and escapes quotes", () => {
  const csv = insightsCsv([row("2026-12-06T10:00:00Z", { views: 10, reactions: 1 }, { content: '=HYPERLINK("http://evil")', accountName: "Say \"hi\"" })]);
  const line = csv.split("\r\n")[1];
  assert.ok(line.includes(`"'=HYPERLINK(""http://evil"")"`));
  assert.ok(line.includes(`"Say ""hi"""`));
  assert.ok(line.endsWith(`"0.1000"`));
});

test("a platform that reports no likes, comments or shares shows no engagement, not zero", () => {
  const insights = buildInsights([
    row("2026-12-06T10:00:00Z", { views: 100, reactions: 10 }),
    row("2026-12-06T10:00:00Z", { impressions: 900 }, { platform: "linkedin" }),
  ], 7, now);
  assert.equal(insights.summary.engagementPerPost, 10, "LinkedIn impressions must not drag the average down");
  assert.equal(insights.summary.engagementRate, 0.1);
  assert.equal(insights.summary.views, 1000, "impressions still count as views");
  assert.equal(insights.platforms.find((group) => group.key === "linkedin")?.engagementPerPost, undefined);
  assert.equal(insights.topPosts.length, 1);
});
