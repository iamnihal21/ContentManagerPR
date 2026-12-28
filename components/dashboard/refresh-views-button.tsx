"use client";

import { useTransition } from "react";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { refreshViews } from "@/app/analytics/actions";
import { Button } from "@/components/ui/button";

export function RefreshViewsButton() {
  const [pending, startTransition] = useTransition();
  const refresh = () => startTransition(async () => {
    toast.loading("Fetching latest views from each platform…", { id: "views" });
    const result = await refreshViews();
    if (result.error) toast.error(result.error, { id: "views" });
    else if (!result.posts) toast.info("No posts from the last 90 days to update.", { id: "views" });
    else toast.success(`Views updated for ${result.posts} ${result.posts === 1 ? "post" : "posts"}.`, { id: "views" });
  });
  return (
    <Button size="sm" variant="secondary" loading={pending} onClick={refresh}>
      {!pending && <RefreshCw className="size-4" aria-hidden />}Refresh views
    </Button>
  );
}
