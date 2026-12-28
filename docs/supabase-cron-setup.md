# Supabase cron setup

Propcast needs two scheduled calls on a live server:

| Job | What it does | When |
|---|---|---|
| `GET /api/cron/publish` | Publishes scheduled posts that are due | Every minute |
| `GET /api/cron/metrics` | Saves today's views for posts from the last 90 days | 09:00 and 23:30 IST |

Both need the header `Authorization: Bearer <CRON_SECRET>`. Without it they return 401.

Supabase can make these calls for you with two built-in extensions: `pg_cron` (the timer) and `pg_net` (makes the HTTP call). You don't need any other scheduler.

## Before you start

1. The app is deployed and reachable on HTTPS, for example `https://app.example.com`. Supabase cannot reach `localhost`.
2. `CRON_SECRET` is set in the app's environment. Use a long random value, e.g. `openssl rand -hex 32`.
3. These migrations have been run in the SQL editor:
   - all files in `supabase/migrations/`, in name order
   - in particular `202612110001_post_metric_snapshots.sql` (views history)

## Step 1: Turn on the extensions

Supabase dashboard → **Database** → **Extensions**. Search for and enable:

- `pg_cron`
- `pg_net`

## Step 2: Store the secret in Vault

Keep the secret out of the job text. Anyone who can read `cron.job` would see it otherwise.

Supabase dashboard → **SQL Editor**, run once (put in your real values):

```sql
select vault.create_secret('https://app.example.com', 'postlane_url');
select vault.create_secret('PASTE_YOUR_CRON_SECRET', 'postlane_cron_secret');
```

To change one later: `select vault.update_secret((select id from vault.secrets where name = 'postlane_cron_secret'), 'NEW_VALUE');`

## Step 3: Create the jobs

Run this in the SQL Editor. It is safe to re-run: each job is removed first if it exists.

```sql
-- Reusable caller: reads URL and secret from Vault at run time.
create or replace function public.postlane_call(path text, timeout_ms int default 120000)
returns bigint language sql security definer set search_path = public as $$
  select net.http_get(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'postlane_url') || path,
    headers := jsonb_build_object('authorization', 'Bearer ' ||
      (select decrypted_secret from vault.decrypted_secrets where name = 'postlane_cron_secret')),
    timeout_milliseconds := timeout_ms
  );
$$;
revoke execute on function public.postlane_call(text, int) from public, anon, authenticated;

select cron.unschedule(jobname) from cron.job
where jobname in ('postlane-publish', 'postlane-views-morning', 'postlane-views-night');

-- Publishing queue, every minute.
select cron.schedule('postlane-publish', '* * * * *', $$ select public.postlane_call('/api/cron/publish', 120000) $$);

-- Views. pg_cron runs in UTC: 03:30 UTC = 09:00 IST, 18:00 UTC = 23:30 IST.
select cron.schedule('postlane-views-morning', '30 3 * * *', $$ select public.postlane_call('/api/cron/metrics', 300000) $$);
select cron.schedule('postlane-views-night',   '0 18 * * *', $$ select public.postlane_call('/api/cron/metrics', 300000) $$);
```

## Step 4: Check it works

Don't wait for 9 AM. Trigger the views job once by hand:

```sql
select public.postlane_call('/api/cron/metrics', 300000);
```

Wait about 30 seconds, then see what the app answered:

```sql
select status_code, content, created
from net._http_response order by created desc limit 5;
```

| You see | Meaning |
|---|---|
| `200` with `{"posts":N,"saved":N,"failed":0,"rateLimited":[]}` | Working |
| `207` | Ran, but some posts failed. Check the app logs |
| `200` with `"rateLimited":["meta"]` or `["google"]` | A platform rate-limited us. The run stopped calling it and kept what it saved. The next run picks up the rest |
| `401` | `CRON_SECRET` in Vault does not match the app's env |
| `503` | The snapshot migration has not been run |
| `404` or no row | Wrong `postlane_url`, or the app is not deployed |

Then check the saved rows:

```sql
select captured_on, count(*), sum(views) from post_metric_snapshots
group by captured_on order by captured_on desc limit 7;
```

Job history (did the timer fire?):

```sql
select j.jobname, d.status, d.start_time, d.return_message
from cron.job_run_details d join cron.job j using (jobid)
order by d.start_time desc limit 20;
```

## Turning jobs off

```sql
select cron.unschedule('postlane-views-morning');
select cron.unschedule('postlane-views-night');
select cron.unschedule('postlane-publish');
```

## How API errors and rate limits are handled

Every Facebook, Instagram and YouTube call goes through `lib/provider-errors.ts`. Each failure is sorted into one kind:

| Kind | Example | What Propcast does |
|---|---|---|
| Login expired or revoked | Meta code 190, Google `invalid_grant` | Marks the connection **expired**. Accounts shows "Reconnect needed", and jobs stop using it |
| Missing permission | Meta code 10 / 200-299, YouTube 403 | Shows "reconnect and allow every permission". Analytics keeps whatever numbers it could still read |
| Rate limit | Meta codes 4, 17, 32, 613, 800xx; YouTube `quotaExceeded`; HTTP 429 | Views job: stops calling that platform for the rest of the run, keeps what it saved, and the next run continues. Publishing: fails that destination with a clear "wait and try again" |
| Temporary outage | HTTP 5xx, timeouts, network errors | Read calls retry up to 2 times with backoff (respects `Retry-After`) |
| Bad input | Instagram wrong aspect ratio or video format | Shows the exact fix, e.g. "Use an H.264/AAC MP4, 3 to 90 seconds long" |

Two rules that protect your accounts:

- **Publishing calls are never retried automatically.** If Facebook times out after receiving a post, a retry could publish it twice.
- **Refresh views is limited to once per 10 minutes** per workspace, and the views job is capped at 200 posts per run, so we stay well inside Meta's hourly limits and YouTube's 10,000-unit daily quota. One stats read costs YouTube 1 unit.

YouTube quota resets at midnight Pacific time (1:30 PM IST, 12:30 PM during US daylight saving).
