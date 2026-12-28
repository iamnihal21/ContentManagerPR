import { ConnectionAction } from "@/components/accounts/connection-action";
import type { ProviderDefinition } from "@/lib/social/providers";

export type ConnectedAccount = { id: string; platform: string; display_name: string; username: string | null; avatar_url: string | null };
export type Connection = { id: string; status: string; social_accounts: ConnectedAccount[] };

/**
 * One row per platform of a connection method. A method can hold several logins (for example two
 * Facebook users), so counts and status cover all of them; each login is managed in All accounts.
 */
export function PlatformRow({ provider, platform, configured, connections }: {
  provider: ProviderDefinition;
  platform: ProviderDefinition["platforms"][number];
  configured: boolean;
  connections: Connection[];
}) {
  const Icon = platform.icon;
  const active = connections.filter((connection) => connection.status === "active");
  const accounts = active.flatMap((connection) => connection.social_accounts ?? []).filter((account) => account.platform === platform.id);
  const missing = active.length > 0 && accounts.length === 0;
  const needsReconnect = connections.length > 0 && active.length < connections.length;

  return (
    <tr>
      <th scope="row">
        <div className="flex items-center gap-3">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-ink text-white"><Icon className="size-4" aria-hidden /></span>
          <div className="min-w-0">
            <p className="font-medium text-ink">{platform.name} <span className="font-normal text-muted">· {provider.name}</span></p>
            <p className="max-w-md text-xs text-muted">{missing && provider.id === "meta" && platform.id === "instagram"
              ? "No Instagram professional account found. Link one to your Facebook Page, then reconnect."
              : missing ? `No ${platform.name} account was found on this login.` : provider.description}</p>
          </div>
        </div>
      </th>
      <td className="num">{accounts.length}</td>
      <td>{!configured ? <span className="badge bg-amber-50 text-amber-800">Setup required</span>
        : needsReconnect ? <span className="badge bg-rose-50 text-rose-700">Reconnect needed</span>
        : missing ? <span className="badge bg-amber-50 text-amber-800">No account found</span>
        : active.length ? <span className="badge bg-emerald-50 text-emerald-800">Connected</span>
        : <span className="badge">Not connected</span>}</td>
      <td className="text-right">
        <ConnectionAction provider={provider.id} configured={configured} name={platform.name} another={connections.length > 0} />
      </td>
    </tr>
  );
}
