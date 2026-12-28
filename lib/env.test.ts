import assert from "node:assert/strict";
import test from "node:test";
import { getServerEnvironment } from "./env.ts";

test("blank credentials for unused providers are treated as unconfigured", () => {
  const originalEnvironment = { ...process.env };
  Object.assign(process.env, {
    NEXT_PUBLIC_APP_URL: "http://localhost:3000",
    NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
    SUPABASE_SERVICE_ROLE_KEY: "service-key",
    TOKEN_ENCRYPTION_KEY: "encryption-key",
    GOOGLE_CLIENT_ID: "google-client-id",
    GOOGLE_CLIENT_SECRET: "google-client-secret",
    META_CLIENT_ID: "",
    META_CLIENT_SECRET: "",
  });

  try {
    const environment = getServerEnvironment();
    assert.equal(environment.GOOGLE_CLIENT_ID, "google-client-id");
    assert.equal(environment.META_CLIENT_ID, undefined);
  } finally {
    process.env = originalEnvironment;
  }
});
