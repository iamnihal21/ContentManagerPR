/** Sample accounts, projects and posts for the publishing pages. Dates are relative to now. */
const ago = (days: number, hour = 13) => { const date = new Date(Date.now() - days * 86_400_000); date.setUTCHours(hour, 30, 0, 0); return date.toISOString(); };

export const demoAccounts = [
  { id: "a-ig", platform: "instagram", display_name: "PropShort", username: "propshort.demo", avatar_url: null },
  { id: "a-fb", platform: "facebook", display_name: "PropShort Page", username: null, avatar_url: null },
  { id: "a-yt", platform: "youtube", display_name: "PropShort Shorts", username: "propshortdemo", avatar_url: null },
];
export const demoConnections = [
  { id: "c-meta", provider: "facebook", status: "active", scopes: [], expires_at: null, connected_at: ago(40), social_accounts: demoAccounts.slice(0, 2) },
  { id: "c-google", provider: "google", status: "active", scopes: [], expires_at: null, connected_at: ago(38), social_accounts: demoAccounts.slice(2) },
];
export const demoProjects = [{ id: "p-1", name: "PropShort", slug: "propshort", description: "Real estate explainers", color: "#4a6883", timezone: "Asia/Kolkata", status: "active" as const, created_at: ago(45), project_social_accounts: demoAccounts.map((account) => ({ social_account_id: account.id })) }];
export const demoComposer = [{ id: "p-1", name: "PropShort", color: "#4a6883", accounts: demoAccounts.map((a) => ({ id: a.id, platform: a.platform, displayName: a.display_name, username: a.username })) }];

const titles = ["Carpet area vs built-up area", "Stamp duty kitni lagti hai?", "Ready flat ya under construction", "Token dene se pehle 3 check", "Maintenance deposit kya hai", "Home loan ke 3 papers", "Floor rise charge ka sach", "Parking alag se kyun?", "RERA number kaise check karein", "Builder ka brochure vs reality", "Possession letter kya hota hai", "EMI ya rent: kya behtar"];
const views = [18400, 12950, 9800, 15200, 7300, 11100, 6400, 8900, 13700, 5600, 4900, 10300];

export const demoPosts = titles.map((title, index) => {
  const scheduled = index < 2, days = scheduled ? -(index + 1) : (index - 1) * 2, when = ago(days, [5, 13, 8][index % 3]);
  return {
    id: `00000000-0000-4000-9000-${String(index).padStart(12, "0")}`, title, content: `${title}. Puri baat video mein.`, status: scheduled ? "scheduled" : "published", scheduled_for: when, created_at: ago(days + 1), published_at: scheduled ? null : when, projects: { name: "PropShort" },
    post_targets: demoAccounts.map((account, at) => ({ id: `t-${index}-${at}`, platform: account.platform, status: scheduled ? "queued" : "published", error_message: null, provider_post_id: null, social_account_id: account.id, social_accounts: { display_name: account.display_name } })),
  };
});

const published = demoPosts.filter((post) => post.status === "published");
const share = { instagram: 0.55, facebook: 0.2, youtube: 0.25 } as Record<string, number>;
export const demoMetrics = (postId: string, platform: string) => {
  const total = views[Number(postId.slice(-12))] ?? 5000, count = Math.round(total * share[platform]);
  return { views: count, reach: Math.round(count * 0.8), reactions: Math.round(count * 0.047), comments: Math.round(count * 0.006), shares: Math.round(count * 0.011) };
};
export const demoRows = () => published.flatMap((post) => post.post_targets.map((target) => ({ targetId: target.id, postId: post.id, title: post.title, content: post.content, platform: target.platform, accountId: target.social_account_id, accountName: target.social_accounts.display_name, publishedAt: post.published_at!, mediaType: "video/mp4", metrics: demoMetrics(post.id, target.platform) })));
export const demoViews = (postId: string) => demoAccounts.reduce((sum, account) => sum + demoMetrics(postId, account.platform).views, 0);
export const demoDaily = (days: number) => Array.from({ length: days }, (_, index) => ({ day: ago(days - 1 - index).slice(0, 10), views: 61_000 + index * 4_300 + (index % 3) * 1_100 }));
