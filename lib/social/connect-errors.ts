/** Why an account connection failed, as a short code in the /accounts URL and a message the user can act on. */
export const connectErrorMessages = {
  browser_changed: "You came back in a different browser or app, so the connection could not be verified. Open Postlane in Safari or Chrome on your phone and connect again there.",
  expired: "The connection took longer than 10 minutes. Try again.",
  state_mismatch: "Another connection was started in the meantime. Close other tabs and try again.",
  signed_out: "You were signed out during the connection. Sign in and try again.",
  wrong_user: "You came back signed in as a different user. Sign in with the account that started the connection.",
  denied: "Permission was not granted. Try again and allow access.",
  provider_error: "The platform rejected the request. Try again.",
  token_exchange: "The platform did not accept the login. Check the app settings for this platform, then try again.",
  discovery: "Logged in, but the accounts could not be loaded. Try again.",
  no_accounts: "Logged in, but no publishable accounts were found. Check that you picked at least one Page or professional account and allowed every permission.",
  connection_failed: "Connection failed. Try again.",
} as const;

export type ConnectErrorCode = keyof typeof connectErrorMessages;

export class ConnectError extends Error {
  code: ConnectErrorCode;
  constructor(code: ConnectErrorCode, message: string) { super(message); this.code = code; }
}

export function connectErrorMessage(code: string | undefined) {
  return connectErrorMessages[(code && code in connectErrorMessages ? code : "connection_failed") as ConnectErrorCode];
}

/** Provider error codes from the callback query string, such as access_denied when the user cancels. */
export function providerErrorCode(error: string, reason?: string | null): ConnectErrorCode {
  return error === "access_denied" || reason === "user_denied" ? "denied" : "provider_error";
}

/** Social apps open links in their own browser, which keeps cookies apart from Safari or Chrome. */
export function isInAppBrowser(userAgent: string | null | undefined) {
  return Boolean(userAgent && /Instagram|FBAN|FBAV|FB_IAB|FBIOS|Threads|LinkedInApp|Twitter|Line\//i.test(userAgent));
}
