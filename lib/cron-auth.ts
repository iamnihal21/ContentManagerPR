import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";

/** True when the request carries `Authorization: Bearer <CRON_SECRET>`. */
export function isCronAuthorized(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const actual = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return Boolean(secret) && actual.length === expected.length && timingSafeEqual(actual, expected);
}
