import { NextRequest, NextResponse } from "next/server";
import { isCronAuthorized } from "@/lib/cron-auth";
import { getErrorMessage } from "@/lib/errors";
import { refreshExpiringInstagramConnections } from "@/lib/instagram-tokens";
import { collectMetricSnapshots } from "@/lib/post-analytics";
import { cleanStudioFiles } from "@/lib/studio/cleanup";

export const maxDuration = 300;

// Runs twice a day: saves today's views for every recent published post (which also feeds account
// ranking), extends Instagram Login tokens before their 60-day expiry, and frees video storage from old Inbox videos.
export async function GET(request: NextRequest) {
  if (!isCronAuthorized(request)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  // Token renewal must not wait on, or fail with, the slower metrics pass.
  const instagramLogins = await refreshExpiringInstagramConnections().catch((error) => {
    console.error("Instagram token refresh failed", getErrorMessage(error));
    return { error: "Could not refresh Instagram logins." };
  });
  const videoStorage = await cleanStudioFiles().catch((error) => {
    console.error("Cleaning video storage failed", getErrorMessage(error));
    return { error: "Could not clean video storage." };
  });
  try {
    const result = await collectMetricSnapshots();
    return NextResponse.json({ ...result, instagramLogins, videoStorage }, { status: result.failed ? 207 : 200 });
  } catch (error) {
    console.error("Metric collection failed", getErrorMessage(error));
    return NextResponse.json({ error: "Could not collect metrics. Check that the snapshot migration is applied.", instagramLogins, videoStorage }, { status: 503 });
  }
}
