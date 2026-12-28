import assert from "node:assert/strict";
import test from "node:test";
import { connectErrorMessage, isInAppBrowser, providerErrorCode } from "./social/connect-errors.ts";

test("in-app browsers of social apps are detected", () => {
  assert.equal(isInAppBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 312.0.0"), true);
  assert.equal(isInAppBrowser("Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148 [FBAN/FBIOS;FBAV/450.0]"), true);
  assert.equal(isInAppBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1"), false);
  assert.equal(isInAppBrowser("Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36"), false);
  assert.equal(isInAppBrowser(null), false);
});

test("connection errors map to a message the user can act on", () => {
  assert.match(connectErrorMessage("browser_changed"), /different browser/);
  assert.equal(connectErrorMessage("<script>"), connectErrorMessage("connection_failed"), "unknown codes fall back to the generic message");
  assert.equal(connectErrorMessage(undefined), connectErrorMessage("connection_failed"));
  assert.equal(providerErrorCode("access_denied"), "denied");
  assert.equal(providerErrorCode("server_error"), "provider_error");
});
