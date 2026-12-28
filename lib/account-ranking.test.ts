import assert from "node:assert/strict";
import test from "node:test";
import { rankAccounts, type AccountPerformance } from "./account-ranking.ts";

const account = (name: string, engagementPerPost: number, views: number): AccountPerformance => ({
  accountId: name, platform: "instagram", name, username: null, posts: 2, measuredPosts: 2,
  views, engagement: engagementPerPost * 2, engagementPerPost,
});

test("ranks accounts by engagement per post, then by views", () => {
  const ranked = rankAccounts([account("low", 1, 900), account("tie-small", 5, 10), account("tie-big", 5, 50)]);
  assert.deepEqual(ranked.map(({ name }) => name), ["tie-big", "tie-small", "low"]);
});
