"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";

/** Shows a one-time toast for a redirect result (e.g. ?error=...), then drops the query so a refresh does not repeat it. */
export function FlashToast({ type, message }: { type: "success" | "error"; message?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    if (!message) return;
    toast[type](message, { id: `flash-${message}` });
    router.replace(pathname, { scroll: false });
  }, [message, pathname, router, type]);
  return null;
}
