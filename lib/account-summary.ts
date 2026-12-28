import { demoConnections } from "@/lib/demo/portal";
import { samplePublishing } from "@/lib/demo/mode";
import { isSupabaseConfigured } from "@/lib/env";
import { listSocialConnections } from "@/lib/social/connections";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** How many accounts are connected, and how many of them need signing in again. Null when signed out. */
export async function accountSummary(): Promise<{ connected: number; needsSignIn: number } | null> {
  let connections: { status: string; social_accounts: unknown[] | null }[] = [];
  if (samplePublishing()) connections = demoConnections;
  else if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;
    try { ({ connections } = await listSocialConnections(user)); } catch { return null; }
  } else return null;
  const count = (list: typeof connections) => list.reduce((sum, connection) => sum + (connection.social_accounts?.length ?? 0), 0);
  return { connected: count(connections), needsSignIn: count(connections.filter((connection) => connection.status !== "active")) };
}
