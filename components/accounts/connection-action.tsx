"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Link2, RefreshCw, Unplug } from "lucide-react";
import { toast } from "sonner";
import { requestErrorMessage } from "@/lib/errors";
import { Button } from "@/components/ui/button";
import type { SocialProviderId } from "@/lib/social/providers";

type Props = {
  provider: SocialProviderId;
  configured: boolean;
  connectionId?: string;
  /** Name of the platform on this row, used in messages. */
  name: string;
  /** Other platforms or accounts that share this login and will be disconnected too. */
  alsoDisconnects?: string[];
  reconnect?: boolean;
  /** A login for this method already exists: connecting adds another one. */
  another?: boolean;
  /** Button text in place of the default. */
  label?: string;
  /** A small icon-only disconnect button, for account cards. */
  compact?: boolean;
};

export function ConnectionAction({ provider, configured, connectionId, name, alsoDisconnects = [], reconnect, another, label, compact }: Props) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  function connect() {
    if (!configured) return toast.error(`${name} is not set up yet. Add its app credentials to the server environment first.`);
    setPending(true);
    toast.loading(`Opening ${name} sign-in…`, { id: "oauth" });
    window.location.assign(`/api/oauth/${provider}/start`);
  }

  async function disconnect() {
    setPending(true);
    try {
      const response = await fetch(`/api/social-connections/${connectionId}`, { method: "DELETE" });
      const result = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not disconnect. Try again or ask a workspace admin.");
      toast.success(`${[name, ...alsoDisconnects].join(" and ")} disconnected.`);
      router.refresh();
    } catch (error) {
      toast.error(requestErrorMessage(error, "Could not disconnect. Try again or ask a workspace admin."));
    } finally {
      setPending(false);
    }
  }

  function confirmDisconnect() {
    const extra = alsoDisconnects.length ? ` This also disconnects ${alsoDisconnects.join(" and ")}, because they share one login.` : "";
    toast.warning(`Disconnect ${name}?`, {
      id: `disconnect-${connectionId}`,
      description: `Scheduled posts to these accounts will be cancelled.${extra}`,
      duration: 10_000,
      action: { label: "Disconnect", onClick: () => void disconnect() },
      cancel: { label: "Keep", onClick: () => undefined },
    });
  }

  if (!connectionId || reconnect) {
    return (
      <Button size="sm" variant={reconnect ? "secondary" : another ? "secondary" : "primary"} className={reconnect ? "!text-human" : ""} disabled={!configured} loading={pending} onClick={connect} title={configured ? undefined : "Add app credentials to enable"}>
        {!pending && (reconnect ? <RefreshCw className="size-4" aria-hidden /> : <Link2 className="size-4" aria-hidden />)}
        {!configured ? "Setup required" : label ?? (reconnect ? "Reconnect" : another ? "Connect another" : "Connect")}
      </Button>
    );
  }

  if (compact) return <button type="button" onClick={confirmDisconnect} disabled={pending} aria-label={`Disconnect ${name}`} title={`Disconnect ${name}`}
    className="grid size-9 place-items-center rounded-lg text-faint hover:bg-raised hover:text-rose-700 disabled:opacity-50"><Unplug className="size-4" aria-hidden /></button>;

  return (
    <Button size="sm" variant="secondary" onClick={confirmDisconnect} loading={pending}>
      {!pending && <Unplug className="size-4" aria-hidden />}Disconnect
    </Button>
  );
}
