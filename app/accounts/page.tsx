import { APP_NAME } from "@/lib/brand";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { Info, Smartphone } from "lucide-react";
import { ConnectionAction } from "@/components/accounts/connection-action";
import { PlatformRow } from "@/components/accounts/provider-card";
import { FlashToast } from "@/components/ui/flash-toast";
import { platformName } from "@/lib/analytics-providers";
import { samplePublishing } from "@/lib/demo/mode";
import { demoConnections } from "@/lib/demo/portal";
import { isSupabaseConfigured } from "@/lib/env";
import { connectErrorMessages, isInAppBrowser } from "@/lib/social/connect-errors";
import { listSocialConnections } from "@/lib/social/connections";
import { getConfiguredProviders, isSocialProvider, providerDefinitions, socialProviderIds } from "@/lib/social/providers";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Connected accounts" };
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

  return (
    <div className="space-y-6">
      <FlashToast type="success" message={query.connected ? `${connectedName} connected. Assign the accounts to a project to start posting.` : undefined} />
      <FlashToast type="error" message={query.error ? errorMessage(query.error, query.provider) : loadError || undefined} />
      {inAppBrowser && <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"><Smartphone className="mt-0.5 size-4 shrink-0" aria-hidden /><p>You are in an app&apos;s built-in browser. Open this page in Safari or Chrome to connect accounts.</p></div>}
      <header><h1 className="text-2xl font-semibold tracking-tight text-ink">Connected accounts</h1><p className="mt-1 max-w-2xl text-sm text-muted">Connect the Facebook Pages, Instagram accounts and YouTube channels {APP_NAME} can publish to.</p></header>

      <section className="space-y-3" aria-labelledby="platforms">
        <h2 id="platforms" className="text-base font-semibold">Platforms</h2>
        <div className="table-wrap">
          <table className="data-table min-w-[680px]">
            <thead><tr><th scope="col">Platform</th><th scope="col" className="num">Accounts</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {socialProviderIds.flatMap((providerId) => {
                const provider = providerDefinitions[providerId];
                const providerConnections = connections.filter((item) => item.provider === providerId);
                return provider.platforms.map((platform) => (
                  <PlatformRow key={`${providerId}-${platform.id}`} provider={provider} platform={platform} configured={samplePublishing() || configuredProviders.includes(providerId)} connections={providerConnections} />
                ));
              })}
            </tbody>
          </table>
        </div>
        <p className="flex gap-2 text-xs leading-5 text-muted"><Info className="mt-0.5 size-4 shrink-0" aria-hidden />Facebook &amp; Instagram uses one Facebook login and brings in Instagram accounts linked to your Pages. Instagram connects business or creator accounts with no Facebook Page. Use Connect another to add accounts under a different login. Personal Facebook profiles and personal Instagram accounts cannot publish automatically.</p>
      </section>

      <section className="space-y-3" aria-labelledby="all-accounts">
        <div className="flex items-baseline justify-between"><h2 id="all-accounts" className="text-base font-semibold">All accounts</h2><span className="text-sm text-muted">{accounts.length} {accounts.length === 1 ? "account" : "accounts"}</span></div>
        <div className="table-wrap">
          <table className="data-table min-w-[820px]">
            <thead><tr><th scope="col">Account</th><th scope="col">Platform</th><th scope="col">Login</th><th scope="col">Connected</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {accounts.map((account) => (
                <tr key={account.id}>
                  <th scope="row">
                    <div className="flex items-center gap-3">
                      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-raised text-xs font-semibold text-muted">{account.display_name.slice(0, 2).toUpperCase()}</span>
                      <div className="min-w-0"><p className="truncate font-medium text-ink">{account.display_name}</p>{account.username && <p className="truncate text-xs text-muted">@{account.username}</p>}</div>
                    </div>
                  </th>
                  <td>{platformName(account.platform)}</td>
                  <td className="text-muted">{isSocialProvider(account.connection.provider) ? providerDefinitions[account.connection.provider].name : account.connection.provider}</td>
                  <td className="whitespace-nowrap text-muted">{account.connection.connected_at ? new Date(account.connection.connected_at).toISOString().slice(0, 10) : "—"}</td>
                  <td>{account.connection.status === "active" ? <span className="badge bg-emerald-50 text-emerald-800">Active</span> : <span className="badge bg-rose-50 text-rose-700">Reconnect needed</span>}</td>
                  <td className="text-right">{isSocialProvider(account.connection.provider) && (
                    <ConnectionAction provider={account.connection.provider} configured={configuredProviders.includes(account.connection.provider)}
                      connectionId={account.connection.id} name={account.display_name} reconnect={account.connection.status !== "active"}
                      alsoDisconnects={(account.connection.social_accounts ?? []).filter((other) => other.id !== account.id).map((other) => other.display_name)} />
                  )}</td>
                </tr>
              ))}
              {accounts.length === 0 && <tr><td colSpan={6} className="py-10 text-center text-muted">No accounts yet. Connect a platform above.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
