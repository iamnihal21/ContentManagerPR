import { APP_NAME } from "@/lib/brand";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { Info, Smartphone } from "lucide-react";
import { ConnectionAction } from "@/components/accounts/connection-action";
import { PageHeader } from "@/components/ui/page-header";
import { PlatformMark } from "@/components/ui/platform-mark";
import { FlashToast } from "@/components/ui/flash-toast";
import { platformName } from "@/lib/analytics-providers";
import { samplePublishing } from "@/lib/demo/mode";
import { demoAccountDetails, demoConnections } from "@/lib/demo/portal";
import { isSupabaseConfigured } from "@/lib/env";
import { connectErrorMessages, isInAppBrowser } from "@/lib/social/connect-errors";
import { listSocialConnections } from "@/lib/social/connections";
import { getConfiguredProviders, isSocialProvider, providerDefinitions, socialPlatforms, socialProviderIds, type SocialProviderId } from "@/lib/social/providers";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Accounts" };
export const dynamic = "force-dynamic";

type SearchParams = Promise<{ connected?: string; error?: string; provider?: string }>;

function errorMessage(error: string, provider?: string) {
  const name = provider && isSocialProvider(provider) ? providerDefinitions[provider].platforms.map((item) => item.name).join(" / ") : "The account";
  const messages: Record<string, string> = {
    cancelled: `${name} connection was cancelled.`,
    denied: `${name} connection was cancelled.`,
    no_accounts: provider === "meta" || provider === "facebook"
      ? "No Facebook Page was found. Create or get admin access to a Facebook Page, then connect again and select it."
      : provider === "instagram"
        ? "No Instagram business or creator account was granted. Connect again and select at least one account."
        : provider === "linkedin" ? "LinkedIn did not return your profile. Connect again and allow every requested permission."
        : "No YouTube channel was found on that Google account. Create a channel first, then connect again.",
    not_allowed: "Only workspace owners and admins can connect or disconnect accounts.",
    provider_not_configured: `${name} is not set up on the server yet. Add its app credentials, then try again.`,
    unknown_provider: "That platform is not supported.",
  };
  return messages[error] ?? (error !== "connection_failed" && error in connectErrorMessages
    ? connectErrorMessages[error as keyof typeof connectErrorMessages]
    : `${name} could not be connected. Check the app's callback URL and permissions, then try again.`);
}

export default async function AccountsPage({ searchParams }: { searchParams: SearchParams }) {
  const query = await searchParams;
  const configuredProviders = getConfiguredProviders();
  const inAppBrowser = isInAppBrowser((await headers()).get("user-agent"));
  let connections: Awaited<ReturnType<typeof listSocialConnections>>["connections"] = [];
  let loadError = "";

  if (samplePublishing()) connections = demoConnections as unknown as typeof connections;
  if (isSupabaseConfigured()) {
    try {
      const supabase = await createSupabaseServerClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (user) ({ connections } = await listSocialConnections(user));
    } catch {
      loadError = "Could not load your connected accounts. Check the database setup and try again.";
    }
  }

  const accounts = connections.flatMap((connection) => (connection.social_accounts ?? []).map((account) => ({ ...account, connection })));
  const connectedName = query.connected && isSocialProvider(query.connected)
    ? providerDefinitions[query.connected].platforms.map((item) => item.name).join(" and ") : "Account";
  const details = new Map(samplePublishing() ? demoAccountDetails.map((account) => [account.id, account]) : []);
  const configured = (provider: SocialProviderId) => samplePublishing() || configuredProviders.includes(provider);
  const platformCount = new Set(accounts.map((account) => account.platform)).size;

  return (
    <>
      <FlashToast type="success" message={query.connected ? `${connectedName} connected. Assign the accounts to a project to start posting.` : undefined} />
      <FlashToast type="error" message={query.error ? errorMessage(query.error, query.provider) : loadError || undefined} />
      <PageHeader title="Accounts" description={accounts.length ? `${accounts.length} ${accounts.length === 1 ? "account" : "accounts"} on ${platformCount} ${platformCount === 1 ? "platform" : "platforms"}. Each one signs in once; ${APP_NAME} keeps the keys encrypted.` : `Connect the Instagram accounts, Facebook Pages, YouTube channels and LinkedIn profiles ${APP_NAME} posts to.`} />
      {inAppBrowser && <div className="mb-5 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"><Smartphone className="mt-0.5 size-4 shrink-0" aria-hidden /><p>You are in an app&apos;s built-in browser. Open this page in Safari or Chrome to connect accounts.</p></div>}

      {(["instagram", "facebook", "youtube", "linkedin"] as const).filter((platform) => socialPlatforms.includes(platform)).map((platform) => {
        const group = accounts.filter((account) => account.platform === platform);
        const providers = socialProviderIds.filter((id) => providerDefinitions[id].platforms.some((item) => item.id === platform));
        return <section key={platform} className="mb-6 grid gap-2.5" aria-labelledby={`platform-${platform}`}>
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <h2 id={`platform-${platform}`} className="section-title flex items-center gap-2.5"><PlatformMark platform={platform} />{platformName(platform)} <span className="text-sm font-medium text-muted">{group.length} {group.length === 1 ? "account" : "accounts"}</span></h2>
            <div className="flex flex-wrap gap-2">{providers.map((provider) => <ConnectionAction key={provider} provider={provider} configured={configured(provider)}
              name={providers.length > 1 ? providerDefinitions[provider].name : platformName(platform)} another={group.length > 0 || connections.some((connection) => connection.provider === provider)}
              label={providers.length > 1 ? `${connections.some((connection) => connection.provider === provider) ? "Add" : "Connect"} with ${providerDefinitions[provider].name}` : undefined} />)}</div>
          </div>
          {group.length ? <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-2.5">
            {group.map((account) => {
              const detail = details.get(account.id), active = account.connection.status === "active", provider = account.connection.provider;
              return <div key={account.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-[14px] border border-line bg-panel p-3.5">
                <span className={`grid size-[34px] place-items-center rounded-full text-sm font-bold ${detail ? detail.brand === "pc" ? "bg-pk text-em-ink" : "bg-em text-em-ink" : "bg-raised text-muted"}`} aria-hidden>{detail ? detail.brand === "pc" ? "PC" : "PS" : account.display_name.slice(0, 2).toUpperCase()}</span>
                <div className="min-w-0"><b className="block truncate text-[15px]">{account.display_name}</b>
                  <small className="block text-[13px] leading-snug text-muted">{[detail?.handle ?? (account.username ? `@${account.username}` : null), detail && `${detail.followers.toLocaleString("en-IN")} followers`, !detail && account.connection.connected_at && `since ${new Date(account.connection.connected_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`].filter(Boolean).join(" · ")}</small></div>
                {isSocialProvider(provider) && active && <ConnectionAction provider={provider} configured={configured(provider)} connectionId={account.connection.id} name={account.display_name} compact
                  alsoDisconnects={(account.connection.social_accounts ?? []).filter((other) => other.id !== account.id).map((other) => other.display_name)} />}
                <div className="col-span-3 -mt-1 flex items-center justify-between gap-2 border-t border-line-soft pt-2.5">
                  {active ? <span className="pill pill-ok">Connected</span> : <span className="pill pill-wait">Signed out</span>}
                  {isSocialProvider(provider) && !active && <ConnectionAction provider={provider} configured={configured(provider)} connectionId={account.connection.id} name={account.display_name} reconnect label="Sign in again" />}
                </div>
              </div>;
            })}
          </div> : <p className="rounded-[14px] border border-dashed border-line-strong p-5 text-sm text-muted">No {platformName(platform)} account yet. {platform === "instagram" ? "Business or creator accounts only." : platform === "facebook" ? "Pages you manage, not personal profiles." : platform === "linkedin" ? "Your profile; company pages after LinkedIn approves the app." : "Any channel on a Google account."}</p>}
        </section>;
      })}

      <section className="mb-6 grid gap-2.5" aria-labelledby="coming-next">
        <h2 id="coming-next" className="section-title">Coming next</h2>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-2.5">
          {[["x", "X", "Posts on your X account"], ["threads", "Threads", "Posts on your Threads profile"]].map(([id, name, note]) =>
            <div key={id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-[14px] border border-line bg-raised p-3.5">
              <PlatformMark platform={id} size={34} /><div><b className="block text-[15px]">{name}</b><small className="text-[13px] text-muted">{note}</small></div><span className="pill">Soon</span>
            </div>)}
        </div>
        <p className="text-[13px] text-muted">Claude already writes a post for each of these. Until they connect, copy the text from the inbox.</p>
      </section>

      <p className="flex gap-2 text-[13px] leading-5 text-muted"><Info className="mt-0.5 size-4 shrink-0" aria-hidden />Facebook &amp; Instagram uses one Facebook login and brings in the Instagram accounts linked to your Pages. Instagram on its own connects business or creator accounts with no Facebook Page. Personal Facebook profiles and personal Instagram accounts cannot post automatically.</p>
    </>
  );
}
