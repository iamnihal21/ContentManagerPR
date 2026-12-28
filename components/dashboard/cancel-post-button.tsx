"use client";

import { useTransition } from "react";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { cancelScheduledPost } from "@/app/calendar/actions";

export function CancelPostButton({ id }: { id: string }) {
  const [pending, startTransition] = useTransition();
  const cancel = () => startTransition(async () => {
    const { error } = await cancelScheduledPost(id);
    if (error) toast.error(error);
    else toast.success("Scheduled post cancelled.");
  });
  return (
    <button type="button" disabled={pending} className="inline-flex items-center gap-1 text-sm font-medium text-rose-700 hover:underline disabled:opacity-50"
      onClick={() => toast.warning("Cancel this scheduled post?", {
        id: `cancel-${id}`, description: "It will not be published. The draft stays in your calendar history.", duration: 10_000,
        action: { label: "Cancel post", onClick: cancel }, cancel: { label: "Keep", onClick: () => undefined },
      })}>
      {pending && <LoaderCircle className="size-3.5 animate-spin" aria-hidden />}Cancel
    </button>
  );
}
