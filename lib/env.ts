import { z } from "zod";

const optionalEnvironmentValue = z.preprocess(
  (value) => typeof value === "string" && value.trim() === "" ? undefined : value,
  z.string().min(1).optional(),
);

const serverEnvironmentSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  TOKEN_ENCRYPTION_KEY: z.string().min(1),
  META_CLIENT_ID: optionalEnvironmentValue,
  META_CLIENT_SECRET: optionalEnvironmentValue,
  META_GRAPH_VERSION: z.string().regex(/^v\d+\.\d+$/).default("v24.0"),
  INSTAGRAM_CLIENT_ID: optionalEnvironmentValue,
  INSTAGRAM_CLIENT_SECRET: optionalEnvironmentValue,
  INSTAGRAM_UNIFIED_CONFIG_ID: optionalEnvironmentValue,
  INSTAGRAM_GRAPH_VERSION: z.string().regex(/^v\d+\.\d+$/).default("v27.0"),
  GOOGLE_CLIENT_ID: optionalEnvironmentValue,
  GOOGLE_CLIENT_SECRET: optionalEnvironmentValue,
});

export type ServerEnvironment = z.infer<typeof serverEnvironmentSchema>;

export function getServerEnvironment(): ServerEnvironment {
  const result = serverEnvironmentSchema.safeParse(process.env);
  if (!result.success) {
    const fields = result.error.issues.map((issue) => issue.path.join(".")).join(", ");
    throw new Error(`Server configuration is incomplete: ${fields}`);
  }
  return result.data;
}

export function isSupabaseConfigured() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

/**
 * The portal's address as scheme + host only, e.g. https://contentmanagerpr.vercel.app.
 * OAuth return addresses must match the provider's settings character for character, so a trailing slash,
 * a path or spaces typed into NEXT_PUBLIC_APP_URL must not end up in them.
 */
export function appOrigin(value: string) {
  return new URL(value.trim()).origin;
}

export function oauthRedirectUri(appUrl: string, provider: string) {
  return `${appOrigin(appUrl)}/api/oauth/${provider}/callback`;
}
