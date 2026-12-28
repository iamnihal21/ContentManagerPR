-- Daily copy of each published destination's lifetime counts, so views can be compared over time.
-- One row per destination per IST day (the app passes the date); a later run on the same day overwrites it.
create table if not exists public.post_metric_snapshots (
  post_target_id uuid not null references public.post_targets(id) on delete cascade,
  post_id uuid not null references public.posts(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  platform text not null,
  captured_on date not null,
  views bigint,
  impressions bigint,
  reach bigint,
  reactions bigint,
  comments bigint,
  shares bigint,
  captured_at timestamptz not null default now(),
  primary key (post_target_id, captured_on)
);

create index if not exists post_metric_snapshots_workspace_idx on public.post_metric_snapshots(workspace_id, captured_on desc);
create index if not exists post_metric_snapshots_post_idx on public.post_metric_snapshots(post_id, captured_on desc);

alter table public.post_metric_snapshots enable row level security;
revoke all on public.post_metric_snapshots from anon, authenticated;

-- Total views per day for a workspace, ending at p_today (the app's IST date). A destination missed
-- on some day keeps its last known count, so a skipped run does not look like a drop in views.
drop function if exists public.workspace_daily_views(uuid, int);
create or replace function public.workspace_daily_views(p_workspace uuid, p_days int, p_today date)
returns table (day date, views bigint)
language sql stable security definer set search_path = public
as $$
  select d::date as day, coalesce(sum(s.views), 0)::bigint as views
  from generate_series(p_today - (least(greatest(p_days, 1), 90) - 1), p_today, interval '1 day') as d
  left join lateral (
    select distinct on (m.post_target_id) m.views
    from public.post_metric_snapshots m
    where m.workspace_id = p_workspace and m.captured_on <= d::date and m.views is not null
    order by m.post_target_id, m.captured_on desc
  ) s on true
  group by d
  order by d;
$$;

-- Latest known views per post (summed across its destinations) and when they were captured.
create or replace function public.latest_post_views(p_workspace uuid, p_posts uuid[])
returns table (post_id uuid, views bigint, captured_at timestamptz)
language sql stable security definer set search_path = public
as $$
  select t.post_id, sum(t.views)::bigint, max(t.captured_at)
  from (
    select distinct on (m.post_target_id) m.post_id, m.views, m.captured_at
    from public.post_metric_snapshots m
    where m.workspace_id = p_workspace and m.post_id = any(p_posts)
    order by m.post_target_id, m.captured_on desc
  ) t
  group by t.post_id;
$$;

revoke execute on function public.workspace_daily_views(uuid, int, date) from public, anon, authenticated;
revoke execute on function public.latest_post_views(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.workspace_daily_views(uuid, int, date) to service_role;
grant execute on function public.latest_post_views(uuid, uuid[]) to service_role;
