-- Stored provider metrics per published destination, refreshed by GET /api/cron/metrics.
alter table public.post_targets add column if not exists metrics jsonb;
alter table public.post_targets add column if not exists metrics_fetched_at timestamptz;

create index if not exists post_targets_metrics_refresh_idx
  on public.post_targets(metrics_fetched_at nulls first) where status = 'published';
create index if not exists post_targets_account_published_idx
  on public.post_targets(social_account_id, published_at desc) where status = 'published';
