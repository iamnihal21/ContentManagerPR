/**
 * Demo mode: sample data, no database, no keys, nothing generated or posted. For showing the portal, e.g. on Vercel.
 * It switches itself off as soon as Supabase is configured, so sample data can never mix with real data.
 */
export const isDemo = () => process.env.DEMO_MODE === "true" && !process.env.NEXT_PUBLIC_SUPABASE_URL;
/**
 * Publishing pages show sample accounts, posts and figures. On in the demo, and in a "live demo" (SAMPLE_PUBLISHING=true)
 * where videos are really made but Meta and Google are not connected yet.
 */
export const samplePublishing = () => !process.env.NEXT_PUBLIC_SUPABASE_URL && (isDemo() || process.env.SAMPLE_PUBLISHING === "true");
