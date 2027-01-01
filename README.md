# Propcast

Propcast is a social publishing workspace for managing multiple projects, connected accounts, scheduled posts, and analytics across Facebook, Instagram and YouTube.

Built with Next.js, TypeScript and Supabase.

## Production features

- Supabase registration, login, email confirmation (with resend) and password reset
- Secure OAuth connections for supported social providers
- Encrypted provider-token storage
- Multi-project creation, account assignment, editing, and archiving
- Project-scoped composer for Facebook Pages and Instagram, plus direct YouTube uploads
- Calendar with scheduled posts, cancellation and draft history
- Publishing outcomes by platform and recent Facebook and Instagram engagement
- Responsive desktop and mobile layouts

## Where the videos come from

Videos are made in the claude.ai Project "PropShort Studio" (news, script, voice, storyboard, film). Its instructions are in [claude-project/](claude-project/). The portal receives the finished videos, asks for approval, posts them and reports the results.

## Production development

```bash
npm install
npm run start:all -- --dev   # portal and post publisher together
```

Open `http://localhost:3000`.

Before committing changes, run:

```bash
npm run typecheck
npm run build
```

## Integration status

The production code includes secure OAuth connection flows for Facebook/Instagram (one Facebook login covers both) and Google/YouTube. Apply the Supabase migrations and copy `.env.example` to `.env.local` before connecting live accounts. Tokens are encrypted with AES-256-GCM before storage and are never exposed to browser clients.

Apply the SQL files in `supabase/migrations/` in filename order. Existing environments must apply new migrations after pulling changes. Projects require `202611180001_projects.sql`; post drafts and publishing require `202611190001_posts.sql`; YouTube uploads require `202611190002_youtube_uploads.sql`.

Generate the encryption key once and store it in your deployment secret manager:

```bash
openssl rand -base64 32
```

Each provider app must use these callback URL patterns:

```text
https://YOUR_DOMAIN/api/oauth/meta/callback
https://YOUR_DOMAIN/api/oauth/facebook/callback
https://YOUR_DOMAIN/api/oauth/instagram/callback
https://YOUR_DOMAIN/api/oauth/google/callback
```

### Publishing with Facebook and Instagram

Apply `202611270001_media_scheduling.sql` after the YouTube migration. It creates the private media bucket and the database function that saves a post and its destinations together. In Projects, assign the Facebook Page and linked Instagram professional account to the same project if you want to publish to both. In Create post, choose the project and check the accounts you want.

Facebook supports text, JPEG or PNG photos, and MP4 videos. Instagram requires a JPEG or MP4 Reel. You can attach one file up to 50 MB and preview it before posting. Use a vertical H.264/AAC MP4 for the first Reel test. Facebook and Instagram require the publishing permissions granted during OAuth. If the provider reports an expired token or missing permission, reconnect the account.

YouTube Shorts use the separate video composer and can be uploaded immediately.

### LinkedIn

1. At https://www.linkedin.com/developers/apps create an app. LinkedIn asks for a company page to own the app; any page you admin works.
2. Products tab: add **Sign In with LinkedIn using OpenID Connect** and **Share on LinkedIn** (both self-serve).
3. Auth tab: add the redirect URL `https://YOUR_DOMAIN/api/oauth/linkedin/callback`, and copy the Client ID and Primary Client Secret into `LINKEDIN_CLIENT_ID` and `LINKEDIN_CLIENT_SECRET`.
4. Accounts → LinkedIn → Connect. Your profile appears; assign it to a project like any other account.

That posts to your own profile. Company pages need the **Community Management API** product, which LinkedIn reviews before approving. Once approved, set `LINKEDIN_ORGANIZATIONS=true` and connect again: every page you administer is added. Do not set it earlier, or LinkedIn refuses the login.

LinkedIn logins last about 60 days and cannot be renewed in the background. When one runs out the account shows Signed out: press Sign in again. Inbox videos post with the LinkedIn tab's text; the portal sends the original film to LinkedIn itself, in 4 MB parts, with its thumbnail. LinkedIn does not give this app post numbers, so Analytics shows a note for LinkedIn destinations.

### Scheduled publishing

Set a strong `CRON_SECRET` in the Next.js server environment and restart the app. For local tests, run `npm run worker` in a second terminal while `npm run dev` is running. For deployment, configure your hosting scheduler to issue an authenticated `GET /api/cron/publish` every minute with `Authorization: Bearer <CRON_SECRET>`. To trigger a single check manually, with the secret exported in your shell, run:

```bash
curl --fail-with-body -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/publish
```

The worker claims up to three due posts per call. Calendar lists the scheduled time in UTC and allows cancellation until a worker starts publishing. Posts records platform errors. Check the destination account before reposting after a timeout, since a provider may have accepted the request before the response was lost.

## Supabase Auth emails

Sign-up confirmation and password-reset emails are sent by Supabase, not by this app. Supabase's built-in email service only delivers to members of your Supabase organization and is heavily rate limited, so real users get no email until you set up custom SMTP (Authentication → Emails → SMTP settings) with a provider such as Resend, Postmark or SES. Also add `https://YOUR_DOMAIN/auth/callback` to Authentication → URL Configuration → Redirect URLs, or the links will not work.

Earlier versions supported X and Threads. Their old connections stay in the database but are hidden and cannot publish. LinkedIn is supported again (see LinkedIn above); a LinkedIn connection from the old version needs Sign in again before it can post.

## Staging and account security

Apply `202611270002_revoke_social_connections.sql` before deploying the account security update. Workspace owners and admins manage social connections. Members can publish, and viewers cannot write. Disconnecting a provider clears its credentials in Propcast, preserves post history, and cancels scheduled posts with a destination on that connection. To invalidate the provider grant itself, remove Propcast in the provider's connected-app settings. This also helps contain previously issued upload links or requests already handed to a provider.

For a company rollout, set `PUBLISHING_ENABLED=false` on every app and worker instance before connecting production accounts. This pauses new Propcast sends and YouTube upload sessions while keeping drafts and analytics available. It does not recall in-flight provider requests or already-issued upload URLs. Review the queue before setting `PUBLISHING_ENABLED=true`, because overdue scheduled posts become eligible immediately. Existing deployments that omit the flag keep their publishing behavior.

Use the production HTTPS origin as `NEXT_PUBLIC_APP_URL`. Restrict portal sign-ups in Supabase for an internal deployment. Keep `TOKEN_ENCRYPTION_KEY`, the service-role credential, and the scheduler secret server-side. Configure the reverse proxy and monitoring to omit OAuth callback query strings, cookies, authorization headers, and signed URLs.

Before rollout, test with an owner, a viewer, a separate workspace, and disposable social channels. Verify role boundaries, private credential storage, disconnect and provider-side revocation, one immediate publish, and one scheduled publish. Compare views and reach in the native analytics tools before and during a small pilot. Platform algorithms, media and audience behavior determine distribution, so a pilot cannot certify identical reach.

## Per-post analytics

Open Analytics and select a published post, or use View analytics in Posts. Propcast reads current counts by destination using the provider post IDs it has recorded. Older posts published outside of Propcast are outside this history. A dash represents a count that the provider did not return.

YouTube supplies video views. Facebook and Instagram supply views where available. Provider metrics may lag behind publishing, and their definitions vary by platform.

### Daily views history

Apply `202612110001_post_metric_snapshots.sql`. It stores one row of counts per destination per day, so Analytics can show total views, daily change and growth for each post.

Views are saved at 09:00 and 23:30 IST, and days are counted in IST. For production, follow [docs/supabase-cron-setup.md](docs/supabase-cron-setup.md): it schedules both the publish job and the authenticated `GET /api/cron/metrics` with Supabase pg_cron, keeping the secret in Vault. Each run covers the newest 200 posts from the last 90 days, and the 23:30 run overwrites the 09:00 numbers with the day's final count. `npm run worker` follows the same two times for local use. Opening a post's analytics page, or clicking Refresh views on Analytics (at most once every 10 minutes), also saves today's numbers.

History only starts from the day this runs: past days cannot be backfilled, because the platforms only return current totals.

## Three ways to connect Facebook and Instagram

- **Facebook & Instagram** uses one Facebook login and brings in every Page the person manages plus the Instagram professional accounts linked to those Pages.
- **Instagram** connects business and creator accounts with no Facebook Page; Instagram's API does not support personal accounts. Newer Meta apps are forced onto Unified Login, which is what the dashboard shows as "API setup with Unified login". It uses your **Meta** app ID and secret plus a configuration ID. In the App Dashboard open Use cases, Instagram, API setup with Unified login, Create new configuration. Choose the Instagram account asset and the permissions `instagram_basic`, `instagram_content_publish` and `instagram_manage_insights`, set the redirect URL to `https://YOUR_DOMAIN/api/oauth/instagram/callback` (Meta requires HTTPS, so local testing needs a tunnel such as ngrok with `NEXT_PUBLIC_APP_URL` set to it), save, and put the configuration ID in `INSTAGRAM_UNIFIED_CONFIG_ID`. The app must belong to a business portfolio, and testers need the Instagram Tester role under Roles. One login can grant several Instagram accounts. Its token belongs to the business, and Meta says whether it expires depends on the configuration, so when a post fails with an expired token the user is asked to reconnect. Older apps that still show "API setup with Instagram login" can instead set `INSTAGRAM_CLIENT_ID` and `INSTAGRAM_CLIENT_SECRET` and leave the configuration ID empty; that 60-day token is extended automatically by `/api/cron/metrics`.
- **Facebook Pages** uses the same Meta app as the combined option with Page permissions only. Add the `facebook` callback URL to the Meta app.

Apply `202612070002_instagram_facebook_providers.sql` before using the new options. If the same Instagram account is connected through two options, the composer refuses a post that selects it twice.

## Multiple accounts and account performance

The OAuth keys in the environment identify the Propcast app itself, one set per provider for the whole deployment. Each customer signs up, connects their own accounts through those apps, and their tokens are stored per workspace. Customers never edit environment variables. Outside your own test users this needs each provider app to be approved for public use.

A provider card in Connected accounts can hold several logins. Use Connect another while signed in to the other account at the provider. One Meta login already brings in every Facebook Page and linked Instagram account it manages.

Apply `202612070001_target_metrics.sql`. The daily views job below also stores each destination's latest counts, which the account ranking reads. Analytics, then top performing accounts, ranks accounts by average likes, comments and shares per post, overall and inside each platform. Only posts published through Propcast are counted.

## Performance dashboard

Analytics shows, for the last 7, 30 or 90 days and optionally one platform: posts published, views, engagement, engagement per post and engagement rate compared with the previous period; engagement and views per day; best day and 4-hour time block to post; results by post type and by platform; the top 10 posts; and a CSV export of the same data. Times are UTC. Engagement is likes, comments and shares, and a platform that reports none of them shows a dash rather than zero. Best time appears once there are at least 6 posts with engagement data, and a slot needs 2 posts to count.

These numbers come from the same twice-daily metrics job as the views history.

## Live preview

https://postlane-social-studio.shadylotus256.chatgpt.site
