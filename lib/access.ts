import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * One shared password in front of the whole portal, for a demo that has no user accounts yet.
 * Real sign-in (Supabase) replaces it: the gate is off as soon as Supabase is configured.
 */
export const ACCESS_COOKIE = "portal_access";
export const accessPassword = () => (process.env.NEXT_PUBLIC_SUPABASE_URL ? "" : process.env.ACCESS_PASSWORD?.trim() ?? "");
/** The cookie holds a fingerprint of the password, never the password. Changing the password signs everyone out. */
export const accessToken = (password = accessPassword()) => createHmac("sha256", password).update("portal-access-v1").digest("hex");
export function safeEqual(a: string, b: string) {
  const left = createHmac("sha256", "compare").update(a).digest(), right = createHmac("sha256", "compare").update(b).digest();
  return timingSafeEqual(left, right);
}
export const hasAccess = (cookie: string | undefined) => !accessPassword() || safeEqual(cookie ?? "", accessToken());
