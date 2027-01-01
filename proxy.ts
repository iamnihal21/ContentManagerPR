import { NextResponse, type NextRequest } from "next/server";
import { ACCESS_COOKIE, accessPassword, hasAccess } from "@/lib/access";
import { legalPaths } from "@/lib/legal";
import { samplePublishing } from "@/lib/demo/mode";
import { refreshSupabaseSession } from "@/lib/supabase/session";

export async function proxy(request: NextRequest) {
  // The password form is checked by the password itself. Browsers send "Origin: null" for it, because of the no-referrer policy.
  if (request.nextUrl.pathname === "/api/unlock") return NextResponse.next();
  // The claude.ai connector calls from Anthropic's servers: no Origin, no cookie. The key in its address is checked by the route.
  if (request.nextUrl.pathname.startsWith("/api/mcp/")) return NextResponse.next();
  if (request.nextUrl.pathname.startsWith("/api/") && ["POST", "PATCH", "PUT", "DELETE"].includes(request.method)) {
    const appUrl = process.env.NEXT_PUBLIC_APP_URL;
    const origin = appUrl ? new URL(appUrl).origin : request.nextUrl.origin;
    if (request.headers.get("origin") !== origin) {
      return NextResponse.json({ error: "Request origin is not allowed." }, { status: 403 });
    }
  }
  const { pathname: target } = request.nextUrl;
  // The privacy policy and data deletion pages stay public: Meta checks them before the app can go Live.
  if (legalPaths.includes(request.nextUrl.pathname)) return NextResponse.next();
  if (accessPassword() && !["/unlock", "/icon.svg"].includes(target) && !hasAccess(request.cookies.get(ACCESS_COOKIE)?.value)) {
    if (target.startsWith("/api/")) return NextResponse.json({ error: "Enter the portal password first." }, { status: 401 });
    return NextResponse.redirect(new URL("/unlock", request.url));
  }
  if (samplePublishing() && request.method !== "GET" && request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "This is a demo. That works once the real accounts are connected." }, { status: 403 });
  }
  const { response, user } = await refreshSupabaseSession(request);
  const { pathname, search } = request.nextUrl;
  const publicPage = pathname === "/login" || pathname.startsWith("/auth/") || pathname.startsWith("/api/");
  // Without Supabase configured there is no session to check; pages show their own setup notice.
  if (!user && !publicPage && process.env.NEXT_PUBLIC_SUPABASE_URL) {
    const login = new URL("/login", request.url);
    if (pathname !== "/") login.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(login);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
