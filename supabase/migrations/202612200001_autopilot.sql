-- AI / human control, topic approval, trending videos and notifications for the content studio.
alter table public.cstudio_content_items add column if not exists control text check (control in ('human'));
alter table public.cstudio_settings add column if not exists worker_seen_at timestamptz;

alter table public.cstudio_content_items drop constraint if exists cstudio_content_items_status_check;
alter table public.cstudio_content_items add constraint cstudio_content_items_status_check check (status in ('topic_review', 'brief', 'storyboard', 'voice', 'drafting',
  'draft_review', 'rendering', 'quality_check', 'needs_changes', 'awaiting_approval', 'approved', 'scheduled', 'published', 'rejected', 'failed'));
alter table public.cstudio_approval_records drop constraint if exists cstudio_approval_records_stage_check;
alter table public.cstudio_approval_records add constraint cstudio_approval_records_stage_check check (stage in ('topic', 'storyboard', 'drafts', 'final'));

-- Public figures of popular short videos, from YouTube's official API. Rows older than 30 days are removed, as its terms require.
create table if not exists public.cstudio_trend_videos (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  video_id text not null, title text not null, channel text not null default '', url text not null, thumbnail_url text,
  views bigint not null default 0, likes bigint not null default 0, comments bigint not null default 0, duration_seconds int not null default 0,
  views_per_day numeric(14, 1) not null default 0, published_at timestamptz not null, fetched_at timestamptz not null default now(),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (workspace_id, video_id)
);
create index if not exists cstudio_trend_videos_rank_idx on public.cstudio_trend_videos(workspace_id, views_per_day desc);

create table if not exists public.cstudio_notifications (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  kind text not null check (kind in ('approval', 'posted', 'problem', 'info')), title text not null, body text not null default '',
  content_item_id uuid references public.cstudio_content_items(id) on delete cascade, dedupe_key text not null,
  read_at timestamptz, telegram text not null default 'off',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (workspace_id, dedupe_key) -- the same event is announced once
);
create index if not exists cstudio_notifications_recent_idx on public.cstudio_notifications(workspace_id, created_at desc);

do $$
declare t text;
begin
  foreach t in array array['cstudio_trend_videos', 'cstudio_notifications'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;
