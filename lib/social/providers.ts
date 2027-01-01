import type { LucideIcon } from "lucide-react";
import { Briefcase, Camera, Play, Users } from "lucide-react";
import { instagramLoginMode } from "./instagram.ts";

// Display order on Connected accounts: the three Facebook and Instagram options sit together.
export const socialProviderIds = ["meta", "instagram", "facebook", "google", "linkedin"] as const;
export type SocialProviderId = (typeof socialProviderIds)[number];
export const socialPlatforms = ["facebook", "instagram", "youtube", "linkedin"] as const;
export type SocialPlatform = (typeof socialPlatforms)[number];

export type ProviderDefinition = {
  id: SocialProviderId;
  name: string;
  description: string;
  platforms: { id: SocialPlatform; name: string; icon: LucideIcon; description: string }[];
  authorizationUrl: string;
  tokenUrl: string;
  scopes: string[];
  scopeSeparator: " " | ",";
  supportsPkce: boolean;
  setupNote: string;
};

export const providerDefinitions: Record<SocialProviderId, ProviderDefinition> = {
  meta: {
    id: "meta",
    name: "Facebook & Instagram",
    description: "Connect Facebook Pages and their Instagram professional accounts.",
    platforms: [
      { id: "facebook", name: "Facebook", icon: Users, description: "Publish posts, photos and videos to Facebook Pages you manage." },
      { id: "instagram", name: "Instagram", icon: Camera, description: "Publish photos and Reels to Instagram professional accounts." },
    ],
    authorizationUrl: "https://www.facebook.com/dialog/oauth",
    tokenUrl: "https://graph.facebook.com/oauth/access_token",
    // business_management: without it, Pages owned by a business portfolio are missing from the list.
    // pages_manage_posts covers text, photos and videos on a Page. It must also be added under the app's Pages use case, or Meta answers "(#100) No permission".
    scopes: ["pages_show_list", "pages_read_engagement", "pages_manage_posts", "business_management", "instagram_basic", "instagram_content_publish", "instagram_manage_insights", "read_insights"],
    scopeSeparator: ",",
    supportsPkce: false,
    setupNote: "Instagram accounts appear here only when they are linked to one of your Facebook Pages.",
  },
  instagram: {
    id: "instagram",
    name: "Instagram",
    description: "Business or creator account, no Facebook needed",
    platforms: [{ id: "instagram", name: "Instagram", icon: Camera, description: "Publish photos and Reels to Instagram business or creator accounts." }],
    authorizationUrl: "https://www.instagram.com/oauth/authorize",
    tokenUrl: "https://api.instagram.com/oauth/access_token",
    scopes: ["instagram_business_basic", "instagram_business_content_publish", "instagram_business_manage_insights"],
    scopeSeparator: ",",
    supportsPkce: false,
    setupNote: "One login can bring in every Instagram account it is granted. Use Connect another for accounts under a different login. Personal accounts are not supported by Instagram's API.",
  },
  facebook: {
    id: "facebook",
    name: "Facebook Pages",
    description: "Facebook Pages only",
    platforms: [{ id: "facebook", name: "Facebook", icon: Users, description: "Publish posts, photos and videos to Facebook Pages you manage." }],
    authorizationUrl: "https://www.facebook.com/dialog/oauth",
    tokenUrl: "https://graph.facebook.com/oauth/access_token",
    scopes: ["pages_show_list", "pages_read_engagement", "pages_manage_posts", "business_management", "read_insights"],
    scopeSeparator: ",",
    supportsPkce: false,
    setupNote: "Uses a Facebook login. One login brings in every Page you manage. Personal profiles cannot be used for automated publishing.",
  },
  google: {
    id: "google",
    name: "YouTube",
    description: "Upload videos and read YouTube channel analytics.",
    platforms: [{ id: "youtube", name: "YouTube", icon: Play, description: "Upload Shorts and read channel video views." }],
    authorizationUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    tokenUrl: "https://oauth2.googleapis.com/token",
    scopes: ["openid", "https://www.googleapis.com/auth/youtube.upload", "https://www.googleapis.com/auth/youtube.readonly"],
    scopeSeparator: " ",
    supportsPkce: true,
    setupNote: "Google may require OAuth verification before external users can connect.",
  },
  linkedin: {
    id: "linkedin",
    name: "LinkedIn",
    description: "Post videos and text to a LinkedIn profile, and to company pages once LinkedIn approves the app.",
    platforms: [{ id: "linkedin", name: "LinkedIn", icon: Briefcase, description: "Publish videos and text posts to your LinkedIn profile or company pages." }],
    authorizationUrl: "https://www.linkedin.com/oauth/v2/authorization",
    tokenUrl: "https://www.linkedin.com/oauth/v2/accessToken",
    // Company pages need the Community Management API. Asking for its scopes before LinkedIn approves the app
    // makes every login fail, so they are added only when LINKEDIN_ORGANIZATIONS=true.
    get scopes() {
      return ["openid", "profile", "w_member_social", ...(linkedinOrganizations() ? ["r_organization_social", "w_organization_social", "rw_organization_admin"] : [])];
    },
    scopeSeparator: " ",
    supportsPkce: false,
    setupNote: "LinkedIn logins last about 60 days. When one runs out, the account shows Signed out: press Sign in again.",
  },
};

/** Company pages are on once LinkedIn approves the Community Management API for the app. */
export function linkedinOrganizations() {
  return process.env.LINKEDIN_ORGANIZATIONS === "true";
}

export function isSocialProvider(value: string): value is SocialProviderId {
  return socialProviderIds.includes(value as SocialProviderId);
}

export function getProviderCredentials(provider: SocialProviderId) {
  // Facebook Pages only is the same Meta app as the combined option, with fewer permissions.
  // Unified Login for Instagram uses the Meta app ID and secret, not a separate Instagram app.
  const prefix = provider === "google" ? "GOOGLE" : provider === "linkedin" ? "LINKEDIN"
    : provider === "instagram" && instagramLoginMode() !== "unified" ? "INSTAGRAM" : "META";
  // Trimmed: a value pasted into the host's settings with a trailing space or line break is otherwise rejected.
  const clientId = process.env[`${prefix}_CLIENT_ID`]?.trim();
  const clientSecret = process.env[`${prefix}_CLIENT_SECRET`]?.trim();
  if (!clientId || !clientSecret) throw new Error(`${providerDefinitions[provider].name} OAuth credentials are not configured.`);
  return { clientId, clientSecret };
}

export function getConfiguredProviders(): SocialProviderId[] {
  return socialProviderIds.filter((provider) => {
    try { getProviderCredentials(provider); return true; } catch { return false; }
  });
}
