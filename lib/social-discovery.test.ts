import assert from "node:assert/strict";
import test from "node:test";
import { discoverSocialAccounts } from "./social/discovery.ts";

test("one Meta login brings in every Facebook Page and its linked Instagram account", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ data: [
    { id: "p1", name: "Page One", access_token: "t1", instagram_business_account: { id: "ig1", username: "one" } },
    { id: "p2", name: "Page Two", access_token: "t2", instagram_business_account: { id: "ig2", username: "two" } },
    { id: "p3", name: "Page Three", access_token: "t3", instagram_business_account: { id: "ig3", username: "three" } },
    { id: "p4", name: "Page Without Instagram", access_token: "t4" },
  ] }));
  const accounts = await discoverSocialAccounts("meta", "user-token");
  assert.deepEqual(accounts.filter((a) => a.platform === "facebook").map((a) => a.externalAccountId), ["p1", "p2", "p3", "p4"]);
  assert.deepEqual(accounts.filter((a) => a.platform === "instagram").map((a) => a.externalAccountId), ["ig1", "ig2", "ig3"]);
  // Each Instagram account publishes with the token of the Page it is linked to.
  assert.equal(accounts.find((a) => a.externalAccountId === "ig2")?.accountAccessToken, "t2");
});
