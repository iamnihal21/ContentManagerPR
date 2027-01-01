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

test("a LinkedIn login brings in the member profile as a person URN, and pages only when switched on", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ sub: "m-42", name: "Asha Rao", picture: "https://media.example/a.jpg" }));
  const previous = process.env.LINKEDIN_ORGANIZATIONS;
  delete process.env.LINKEDIN_ORGANIZATIONS;
  try {
    const accounts = await discoverSocialAccounts("linkedin", "member-token");
    assert.deepEqual(accounts.map((account) => [account.platform, account.externalAccountId, account.displayName]), [["linkedin", "urn:li:person:m-42", "Asha Rao"]]);
    assert.equal(fetch.mock.callCount(), 1, "no company-page lookups without LINKEDIN_ORGANIZATIONS=true");
    assert.equal(String(fetch.mock.calls[0].arguments[0]), "https://api.linkedin.com/v2/userinfo");
  } finally {
    if (previous === undefined) delete process.env.LINKEDIN_ORGANIZATIONS; else process.env.LINKEDIN_ORGANIZATIONS = previous;
  }
});
