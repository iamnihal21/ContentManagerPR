import assert from "node:assert/strict";
import test from "node:test";
import { authErrorMessage, validateCredentials } from "./auth-validation.ts";

test("flags the right field for each credential problem", () => {
  assert.deepEqual(validateCredentials("login", "", "x")?.fields, ["email"]);
  assert.deepEqual(validateCredentials("login", "not-an-email", "x")?.fields, ["email"]);
  assert.deepEqual(validateCredentials("login", "a@b.co", "")?.fields, ["password"]);
  assert.equal(validateCredentials("login", "a@b.co", "short"), null, "sign-in must not enforce the new-password rules");
  assert.equal(validateCredentials("forgot", "a@b.co"), null);
  assert.match(validateCredentials("signup", "a@b.co", "abc12", "abc12")!.message, /8 characters/);
  assert.match(validateCredentials("signup", "a@b.co", "abcdefgh", "abcdefgh")!.message, /letter and one number/);
  assert.deepEqual(validateCredentials("signup", "a@b.co", "abcdefg1", "")?.fields, ["confirm"]);
  assert.match(validateCredentials("signup", "a@b.co", "abcdefg1", "abcdefg2")!.message, /do not match/);
  assert.equal(validateCredentials("signup", "a@b.co", "abcdefg1", "abcdefg1"), null);
});

test("maps Supabase errors to plain language", () => {
  assert.equal(authErrorMessage("Invalid login credentials"), "Wrong email or password.");
  assert.match(authErrorMessage("email rate limit exceeded"), /Too many attempts/);
  assert.match(authErrorMessage("Error sending confirmation email"), /could not send the email/);
});
