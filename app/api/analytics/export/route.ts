import { NextRequest, NextResponse } from "next/server";
import { getInsightRows, parsePlatform } from "@/lib/analytics-insights";
import { insightsCsv, parseRange, periodStart } from "@/lib/insights";
import { getDefaultWorkspaceId } from "@/lib/social/connections";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const workspace = await getDefaultWorkspaceId(user.id);
  if (!workspace) return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
  const range = parseRange(request.nextUrl.searchParams.get("range") ?? undefined);
  const platform = parsePlatform(request.nextUrl.searchParams.get("platform") ?? undefined);
  const result = await getInsightRows(workspace, new Date(periodStart(range)).toISOString(), platform);
  if ("error" in result) {
    console.error("Analytics export failed");
    return NextResponse.json({ error: "Could not export analytics." }, { status: 500 });
  }
  return new NextResponse(insightsCsv(result.rows), { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="postlane-analytics-${range === 1 ? "today" : `${range}d`}${platform ? `-${platform}` : ""}.csv"`,
    "Cache-Control": "no-store",
  } });
}
