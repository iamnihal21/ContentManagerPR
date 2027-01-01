import { callProvider, ProviderError } from "../provider-errors.ts";
import { linkedinApi, linkedinHeaders } from "../publishing/linkedin.ts";
import { linkedinOrganizations, type SocialPlatform, type SocialProviderId } from "./providers.ts";
import { instagramGraphUrl, instagramLoginMode, unifiedGraphUrl, unwrapInstagramData } from "./instagram.ts";

export type DiscoveredSocialAccount = {
  platform: SocialPlatform;
  externalAccountId: string;
  displayName: string;
  username?: string;
  avatarUrl?: string;
  accountAccessToken?: string;
  metadata?: Record<string, unknown>;
};

async function providerFetch<T>(url: string, accessToken: string): Promise<T> {
  const host = new URL(url).hostname;
  const google = host.endsWith("googleapis.com");
  const label = google ? "YouTube" : host.endsWith("instagram.com") ? "Instagram" : "Facebook";
  return (await callProvider<T>(url, { family: google ? "google" : "meta", label, retry: true,
    headers: { Authorization: `Bearer ${accessToken}` } })).data;
}

async function linkedinFetch<T>(path: string, accessToken: string): Promise<T> {
  return (await callProvider<T>(`${linkedinApi}${path}`, { family: "linkedin", label: "LinkedIn", retry: true, headers: linkedinHeaders(accessToken) })).data;
}

type LinkedInOrganization = { id?: number; localizedName?: string; vanityName?: string };

/** The member's own profile, plus (with the Community Management API) every company page they administer. */
async function discoverLinkedIn(accessToken: string): Promise<DiscoveredSocialAccount[]> {
  const me = await linkedinFetch<{ sub?: string; name?: string; picture?: string }>("/v2/userinfo", accessToken);
  if (!me.sub) throw new Error("LinkedIn did not return the member ID.");
  const accounts: DiscoveredSocialAccount[] = [{ platform: "linkedin", externalAccountId: `urn:li:person:${me.sub}`,
    displayName: me.name || "LinkedIn profile", avatarUrl: me.picture, metadata: { kind: "person" } }];
  if (!linkedinOrganizations()) return accounts;
  try {
    const acls = await linkedinFetch<{ elements?: { organization?: string }[] }>("/rest/organizationAcls?q=roleAssignee&role=ADMINISTRATOR&state=APPROVED", accessToken);
    const ids = [...new Set((acls.elements ?? []).map((acl) => acl.organization?.match(/^urn:li:organization:(\d+)$/)?.[1]).filter((id): id is string => Boolean(id)))];
    for (const id of ids.slice(0, 50)) {
      const page = await linkedinFetch<LinkedInOrganization>(`/rest/organizations/${id}`, accessToken).catch(() => ({} as LinkedInOrganization));
      accounts.push({ platform: "linkedin", externalAccountId: `urn:li:organization:${id}`, displayName: page.localizedName ?? `LinkedIn page ${id}`,
        username: page.vanityName, metadata: { kind: "organization" } });
    }
  } catch (error) {
    // Pages are optional: a missing approval must not block connecting the profile.
    if (!(error instanceof ProviderError) || (error.kind !== "permission" && error.kind !== "invalid")) throw error;
    console.error("LinkedIn company pages could not be listed", error.message);
  }
  return accounts;
}

export async function discoverSocialAccounts(provider: SocialProviderId, accessToken: string): Promise<DiscoveredSocialAccount[]> {
  switch (provider) {
    case "linkedin":
      return discoverLinkedIn(accessToken);
    case "google": {
      const payload = await providerFetch<{ items?: { id: string; snippet: { title: string; customUrl?: string; thumbnails?: { default?: { url: string } } } }[] }>("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", accessToken);
      return (payload.items ?? []).map((channel) => ({ platform: "youtube", externalAccountId: channel.id, displayName: channel.snippet.title, username: channel.snippet.customUrl, avatarUrl: channel.snippet.thumbnails?.default?.url }));
    }
    case "instagram": {
      if (instagramLoginMode() === "unified") {
        // One Unified login can grant several Instagram professional accounts; each id works for publishing and insights.
        const payload = await providerFetch<{ data?: { id: string | number; username?: string }[] }>(`${unifiedGraphUrl()}/me/assigned_instagram_accounts?fields=id,username`, accessToken);
        return (payload.data ?? []).map((account) => ({ platform: "instagram" as const, externalAccountId: String(account.id),
          displayName: account.username ?? "Instagram account", username: account.username, metadata: { login: "unified" } }));
      }
      const fields = "user_id,username,name,profile_picture_url,account_type";
      const payload = await providerFetch<unknown>(`${instagramGraphUrl()}/me?fields=${encodeURIComponent(fields)}`, accessToken);
      const me = unwrapInstagramData<{ user_id?: string | number; id?: string; username?: string; name?: string; profile_picture_url?: string; account_type?: string }>(payload);
      // user_id is the professional account ID that publishing and insights use; id is only app-scoped.
      if (!me?.user_id) throw new Error("Instagram did not return the account ID.");
      return [{ platform: "instagram", externalAccountId: String(me.user_id), displayName: me.name || me.username || "Instagram account",
        username: me.username, avatarUrl: me.profile_picture_url, metadata: { login: "instagram", account_type: me.account_type } }];
    }
    case "facebook":
    case "meta": {
      const version = process.env.META_GRAPH_VERSION ?? "v24.0";
      const fields = "id,name,picture,access_token,instagram_business_account{id,username,name,profile_picture_url}";
      const payload = await providerFetch<{ data?: Array<{ id: string; name: string; picture?: { data?: { url?: string } }; access_token?: string; instagram_business_account?: { id: string; username?: string; name?: string; profile_picture_url?: string } }> }>(`https://graph.facebook.com/${version}/me/accounts?fields=${encodeURIComponent(fields)}`, accessToken);
      return (payload.data ?? []).flatMap((page) => {
        const accounts: DiscoveredSocialAccount[] = [{ platform: "facebook", externalAccountId: page.id, displayName: page.name, avatarUrl: page.picture?.data?.url, accountAccessToken: page.access_token }];
        if (provider === "meta" && page.instagram_business_account) {
          const instagram = page.instagram_business_account;
          accounts.push({ platform: "instagram", externalAccountId: instagram.id, displayName: instagram.name ?? instagram.username ?? page.name, username: instagram.username, avatarUrl: instagram.profile_picture_url, accountAccessToken: page.access_token, metadata: { facebook_page_id: page.id } });
        }
        return accounts;
      });
    }
  }
}
