import { instagramLoginKind, refreshInstagramToken } from "@/lib/social/instagram";
import { decryptSecret, encryptSecret } from "@/lib/social/crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const refreshBeforeMs = 7 * 86400_000;
type InstagramConnection = { id: string; status: string; access_token_ciphertext: string; expires_at: string | null };

async function refreshAndStore(connection: InstagramConnection, token: string) {
  const refreshed = await refreshInstagramToken(token);
  const now = Date.now();
  // Only replace the token we read, so two refreshes running at once cannot overwrite each other.
  const { error } = await createSupabaseAdminClient().from("social_connections").update({
    access_token_ciphertext: await encryptSecret(refreshed.accessToken),
    expires_at: new Date(now + refreshed.expiresIn * 1000).toISOString(),
    last_error: null,
    updated_at: new Date(now).toISOString(),
  }).eq("id", connection.id).eq("status", "active").eq("access_token_ciphertext", connection.access_token_ciphertext);
  if (error) throw error;
  return refreshed.accessToken;
}

/** Returns a usable token for an Instagram Login connection, extending it when it is within a week of expiry. */
export async function getValidInstagramToken(connection: InstagramConnection) {
  if (connection.status !== "active") throw new Error("Reconnect this Instagram account before publishing.");
  const expiresAt = connection.expires_at ? Date.parse(connection.expires_at) : Number.POSITIVE_INFINITY;
  if (expiresAt <= Date.now()) throw new Error("The Instagram login expired. Reconnect the account and try again.");
  const token = await decryptSecret(connection.access_token_ciphertext);
  if (expiresAt - Date.now() > refreshBeforeMs) return token;
  try {
    return await refreshAndStore(connection, token);
  } catch {
    return token; // Still valid for now; the next run retries the refresh.
  }
}

/** Keeps idle Instagram logins alive: a token that is not refreshed within 60 days cannot be refreshed at all. */
export async function refreshExpiringInstagramConnections(limit = 20) {
  const now = Date.now();
  const { data, error } = await createSupabaseAdminClient().from("social_connections")
    .select("id,status,access_token_ciphertext,expires_at,social_accounts(metadata)").eq("provider", "instagram").eq("status", "active")
    .gt("expires_at", new Date(now).toISOString()).lt("expires_at", new Date(now + refreshBeforeMs).toISOString())
    .order("expires_at").limit(limit);
  if (error) throw error;
  let refreshed = 0;
  // Only Instagram Login tokens use this refresh. Unified Login tokens belong to a business system user.
  const due = (data as unknown as (InstagramConnection & { social_accounts: { metadata: unknown }[] })[])
    .filter((connection) => connection.social_accounts.some((account) => instagramLoginKind("instagram", account.metadata) === "instagram"));
  for (const connection of due) {
    try {
      await refreshAndStore(connection, await decryptSecret(connection.access_token_ciphertext));
      refreshed++;
    } catch {
      await createSupabaseAdminClient().from("social_connections")
        .update({ last_error: "Instagram token refresh failed.", updated_at: new Date().toISOString() }).eq("id", connection.id);
    }
  }
  return { checked: due.length, refreshed };
}
