import { NextRequest, NextResponse } from "next/server";
import { getServerEnvironment, oauthRedirectUri } from "@/lib/env";
import { getErrorMessage } from "@/lib/errors";
import { ConnectError, providerErrorCode } from "@/lib/social/connect-errors";
import { assertConnectionManager, saveSocialConnection } from "@/lib/social/connections";
import { discoverSocialAccounts } from "@/lib/social/discovery";
import { decodeOAuthSession, exchangeAuthorizationCode } from "@/lib/social/oauth";
import { isSocialProvider } from "@/lib/social/providers";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest, context: { params: Promise<{ provider: string }> }) {
  const { provider } = await context.params;
  const destination = new URL("/accounts", request.url);
  if (!isSocialProvider(provider)) return NextResponse.redirect(new URL("/accounts?error=unknown_provider", request.url));

  const cookieName = `postlane_oauth_${provider}`;
  try {
    const providerError = request.nextUrl.searchParams.get("error");
    if (providerError) throw new ConnectError(providerErrorCode(providerError, request.nextUrl.searchParams.get("error_reason")), `Provider authorization failed: ${providerError}`);
    const code = request.nextUrl.searchParams.get("code");
    const returnedState = request.nextUrl.searchParams.get("state");
    // The session cookie ties the callback to the browser that started the connection. On phones the
    // platform's app can send the user back to another browser, where this cookie does not exist.
    const cookie = request.cookies.get(cookieName)?.value;
    if (!cookie) throw new ConnectError("browser_changed", "OAuth session cookie missing.");
    const session = await decodeOAuthSession(cookie);
    if (!session) throw new ConnectError("expired", "OAuth session expired or invalid.");
    if (!code || !returnedState || session.state !== returnedState) throw new ConnectError("state_mismatch", "OAuth state validation failed.");

    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new ConnectError("signed_out", "No signed-in user at callback.");
    if (user.id !== session.userId || session.provider !== provider) throw new ConnectError("wrong_user", "OAuth session does not match.");
    await assertConnectionManager(user.id, session.workspaceId);

    const environment = getServerEnvironment();
    const redirectUri = oauthRedirectUri(environment.NEXT_PUBLIC_APP_URL, provider);
    let tokens;
    try { tokens = await exchangeAuthorizationCode(provider, code, redirectUri, session.codeVerifier); }
    catch (error) { throw new ConnectError("token_exchange", getErrorMessage(error)); }
    let accounts;
    try { accounts = await discoverSocialAccounts(provider, tokens.accessToken); }
    catch (error) { throw new ConnectError("discovery", getErrorMessage(error)); }
    if (!accounts.length) throw new ConnectError("no_accounts", "No publishable accounts were returned.");
    await saveSocialConnection({ user, workspaceId: session.workspaceId, provider, tokens, accounts });
    destination.searchParams.set("connected", provider);
  } catch (error) {
    // The reason helps diagnose provider setup. Messages are ours or the provider's error text; tokens are never included.
    const code = error instanceof ConnectError ? error.code : "connection_failed";
    console.error("OAuth callback failed", { provider, code, reason: getErrorMessage(error).slice(0, 300), userAgent: request.headers.get("user-agent")?.slice(0, 200) });
    destination.searchParams.set("error", code);
    destination.searchParams.set("provider", provider);
  }

  const response = NextResponse.redirect(destination);
  response.cookies.set(cookieName, "", { path: `/api/oauth/${provider}`, maxAge: 0 });
  return response;
}
