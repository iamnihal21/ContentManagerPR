/** Sample accounts, projects and posts for the publishing pages. Dates are relative to now. */
const day = 86_400_000;
/** A time `days` from today (negative = in the future), at an IST clock time. */
const at = (days: number, hour = 19, minute = 30) => {
  const date = new Date(Date.now() - days * day);
  date.setUTCHours(hour, minute, 0, 0);
  return new Date(date.getTime() - 330 * 60_000).toISOString();
};

type Brand = "ps" | "pc";
const sampleAccounts: { id: string; platform: "instagram" | "facebook" | "youtube"; display_name: string; username: string | null; handle: string; followers: number; brand: Brand; signedOut?: boolean }[] = [
  { id: "a-ig-1", platform: "instagram", display_name: "PropShort", username: "propshort.in", handle: "@propshort.in", followers: 48_200, brand: "ps" },
  { id: "a-ig-2", platform: "instagram", display_name: "PropCompare", username: "propcompare", handle: "@propcompare", followers: 12_600, brand: "pc" },
  { id: "a-ig-3", platform: "instagram", display_name: "PropShort Ahmedabad", username: "propshort.amd", handle: "@propshort.amd", followers: 9_100, brand: "ps" },
  { id: "a-ig-4", platform: "instagram", display_name: "PropShort NRI", username: "propshort.nri", handle: "@propshort.nri", followers: 6_400, brand: "ps" },
  { id: "a-ig-5", platform: "instagram", display_name: "PropShort Luxury", username: "propshort.luxe", handle: "@propshort.luxe", followers: 3_200, brand: "ps" },
  { id: "a-fb-1", platform: "facebook", display_name: "PropShort", username: null, handle: "PropShort India", followers: 31_500, brand: "ps" },
  { id: "a-fb-2", platform: "facebook", display_name: "PropCompare", username: null, handle: "PropCompare", followers: 8_800, brand: "pc" },
  { id: "a-fb-3", platform: "facebook", display_name: "PropShort Ahmedabad", username: null, handle: "PropShort Ahmedabad", followers: 5_200, brand: "ps" },
  { id: "a-fb-4", platform: "facebook", display_name: "PropShort NRI", username: null, handle: "PropShort NRI", followers: 4_100, brand: "ps", signedOut: true },
  { id: "a-fb-5", platform: "facebook", display_name: "PropShort Gujarat", username: null, handle: "PropShort Gujarat", followers: 2_700, brand: "ps" },
  { id: "a-yt-1", platform: "youtube", display_name: "PropShort", username: "PropShort", handle: "@PropShort", followers: 22_400, brand: "ps" },
  { id: "a-yt-2", platform: "youtube", display_name: "PropCompare", username: "PropCompare", handle: "@PropCompare", followers: 4_900, brand: "pc" },
];

/** Accounts with the extra details only the demo has (followers, brand, signed out). */
export const demoAccountDetails = sampleAccounts;
export const demoAccounts = sampleAccounts.map(({ id, platform, display_name, username }) => ({ id, platform, display_name, username, avatar_url: null }));
const pick = (...ids: string[]) => demoAccounts.filter((account) => ids.includes(account.id));
export const demoConnections = [
  { id: "c-meta", provider: "meta", status: "active", scopes: [], expires_at: null, connected_at: at(40), social_accounts: pick("a-ig-1", "a-ig-3", "a-ig-4", "a-ig-5", "a-fb-1", "a-fb-3", "a-fb-5") },
  { id: "c-meta-2", provider: "meta", status: "active", scopes: [], expires_at: null, connected_at: at(36), social_accounts: pick("a-ig-2", "a-fb-2") },
  { id: "c-facebook", provider: "facebook", status: "expired", scopes: [], expires_at: null, connected_at: at(60), social_accounts: pick("a-fb-4") },
  { id: "c-google", provider: "google", status: "active", scopes: [], expires_at: null, connected_at: at(38), social_accounts: pick("a-yt-1") },
  { id: "c-google-2", provider: "google", status: "active", scopes: [], expires_at: null, connected_at: at(30), social_accounts: pick("a-yt-2") },
];
const brandAccounts = (brand: Brand) => sampleAccounts.filter((account) => account.brand === brand);
export const demoProjects = ([["p-1", "PropShort", "propshort", "Real estate news and explainers", "#00a86b", "ps"], ["p-2", "PropCompare", "propcompare", "Side-by-side property comparisons", "#ff8fab", "pc"]] as const)
  .map(([id, name, slug, description, color, brand]) => ({ id, name, slug, description, color, timezone: "Asia/Kolkata", status: "active" as const, created_at: at(45), project_social_accounts: brandAccounts(brand).map((account) => ({ social_account_id: account.id })) }));
export const demoComposer = demoProjects.map((project) => ({ id: project.id, name: project.name, color: project.color,
  accounts: demoAccounts.filter((account) => project.project_social_accounts.some((link) => link.social_account_id === account.id)).map((a) => ({ id: a.id, platform: a.platform, displayName: a.display_name, username: a.username })) }));

const main = ["a-ig-1", "a-fb-1", "a-yt-1"];
const regional = ["a-ig-3", "a-fb-3", "a-fb-5"];
const nri = ["a-ig-4", "a-fb-4"];
const plan: { title: string; days: number; hour: number; minute: number; views: number; accounts: string[]; failed?: string }[] = [
  { title: "High-rise ke lower floors: sasta ya risky?", days: -1, hour: 19, minute: 30, views: 0, accounts: [...main, ...regional] },
  { title: "Fire safety: high-rise mein 5 checks", days: -2, hour: 13, minute: 0, views: 0, accounts: [...main, "a-ig-3"] },
  { title: "Sanand plots: industrial boom ka asar", days: -4, hour: 19, minute: 30, views: 0, accounts: [...main, ...regional] },
  { title: "Repo rate cut: aapki EMI kitni ghategi?", days: 1, hour: 19, minute: 30, views: 41_200, accounts: [...main, ...regional, "a-ig-4"] },
  { title: "GIFT City office leasing record", days: 2, hour: 13, minute: 0, views: 18_600, accounts: [...main, ...nri], failed: "a-fb-4" },
  { title: "Carpet area vs built-up area", days: 3, hour: 19, minute: 30, views: 52_800, accounts: [...main, ...regional] },
  { title: "Stamp duty: Gujarat vs Maharashtra", days: 5, hour: 19, minute: 30, views: 27_400, accounts: [...main, "a-fb-5"] },
  { title: "Metro phase 2: kis area ko faayda?", days: 6, hour: 13, minute: 0, views: 33_900, accounts: [...main, ...regional] },
  { title: "RERA number kaise check karein", days: 9, hour: 19, minute: 30, views: 13_700, accounts: main },
  { title: "Token dene se pehle 3 check", days: 12, hour: 13, minute: 0, views: 15_200, accounts: [...main, "a-ig-3"] },
  { title: "EMI ya rent: kya behtar", days: 16, hour: 19, minute: 30, views: 10_300, accounts: main },
  { title: "Ready flat ya under construction", days: 20, hour: 19, minute: 30, views: 9_800, accounts: main },
  { title: "Home loan ke 3 papers", days: 25, hour: 13, minute: 0, views: 11_100, accounts: main },
];

export const demoPosts = plan.map((entry, index) => {
  const scheduled = entry.days < 0, when = at(entry.days, entry.hour, entry.minute);
  const status = scheduled ? "scheduled" : entry.failed ? "partially_failed" : "published";
  return {
    id: `00000000-0000-4000-9000-${String(index).padStart(12, "0")}`, title: entry.title, content: `${entry.title}. Puri baat video mein.`, status, scheduled_for: when, created_at: at(Math.max(entry.days, 0) + 1), published_at: scheduled ? null : when, projects: { name: "PropShort" },
    post_targets: pick(...entry.accounts).map((account) => {
      const failed = account.id === entry.failed;
      return { id: `t-${index}-${account.id}`, platform: account.platform, status: scheduled ? "queued" : failed ? "failed" : "published", error_message: failed ? "The Facebook login expired. Sign in again on the Accounts page." : null, provider_post_id: null, social_account_id: account.id, social_accounts: { display_name: account.display_name } };
    }),
  };
});

const share = { instagram: 0.62, facebook: 0.16, youtube: 0.22 } as Record<string, number>;
const postOf = (postId: string) => demoPosts[Number(postId.slice(-12))];
/** One destination's numbers: the platform's share of the post's views, split over its accounts on that platform. */
export const demoMetrics = (postId: string, platform: string) => {
  const post = postOf(postId), total = plan[Number(postId.slice(-12))]?.views ?? 5000;
  const onPlatform = post?.post_targets.filter((target) => target.platform === platform && target.status === "published").length || 1;
  const count = Math.round(total * share[platform] / onPlatform);
  return { views: count, reach: Math.round(count * 0.8), reactions: Math.round(count * 0.047), comments: Math.round(count * 0.006), shares: Math.round(count * 0.011) };
};
const published = demoPosts.filter((post) => post.published_at);
export const demoRows = () => published.flatMap((post) => post.post_targets.filter((target) => target.status === "published").map((target) => ({ targetId: target.id, postId: post.id, title: post.title, content: post.content, platform: target.platform, accountId: target.social_account_id, accountName: target.social_accounts.display_name, publishedAt: post.published_at!, mediaType: "video/mp4", metrics: demoMetrics(post.id, target.platform) })));
export const demoViews = (postId: string) => (postOf(postId)?.post_targets ?? []).filter((target) => target.status === "published").reduce((sum, target) => sum + demoMetrics(postId, target.platform).views, 0);
/** Running total of views per day, growing by a wavy daily amount like a real account. */
export const demoDaily = (days: number) => {
  let total = 96_000, daily = 4200;
  const all = Array.from({ length: 120 }, (_, index) => {
    daily = Math.max(1800, daily + Math.sin(index * 1.7) * 900 + Math.cos(index * 0.6) * 500 + 38);
    total += Math.round(daily);
    return total;
  });
  return all.slice(-days).map((views, index, list) => ({ day: new Date(Date.now() - (list.length - 1 - index) * day).toISOString().slice(0, 10), views }));
};
