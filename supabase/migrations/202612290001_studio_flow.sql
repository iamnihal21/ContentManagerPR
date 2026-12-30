-- The video flow: Claude (on the owner's computer) offers topics, the owner chooses one in the portal,
-- Claude makes the video and sends it back to the Inbox, the owner approves, the portal posts it.
-- Only trusted server code with the service role reads or writes these tables: no client policies.

-- One computer per workspace. The portal keeps only a hash of its key.
create table if not exists public.studio_workers (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null unique references public.workspaces(id) on delete cascade,
  token_hash text not null unique,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz,
  machine text check (machine is null or char_length(machine) <= 100),
  busy_with uuid,
  topics_requested_at timestamptz
);

create table if not exists public.studio_topics (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  batch_id uuid not null,
  rank smallint not null default 1,
  headline text not null check (char_length(headline) between 1 and 300),
  why text check (char_length(why) <= 600),
  hook text check (char_length(hook) <= 300),
  source_name text check (char_length(source_name) <= 200),
  source_url text check (char_length(source_url) <= 1000),
  story_date date,
  look smallint check (look between 1 and 6),
  score numeric(3,1) check (score between 0 and 10),
  recommended boolean not null default false,
  custom boolean not null default false,
  status text not null default 'offered'
    check (status in ('offered', 'chosen', 'making', 'ready', 'failed', 'skipped', 'expired')),
  change_notes text check (char_length(change_notes) <= 3000),
  step text check (char_length(step) <= 300),
  error text check (char_length(error) <= 1000),
  attempts smallint not null default 0,
  chosen_by uuid references auth.users(id) on delete set null,
  chosen_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists studio_topics_workspace_status_idx on public.studio_topics(workspace_id, status, created_at desc);

create table if not exists public.studio_videos (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  topic_id uuid references public.studio_topics(id) on delete set null,
  title text not null check (char_length(title) between 1 and 200),
  look smallint check (look between 1 and 6),
  seconds numeric(6,1),
  score smallint check (score between 0 and 100),
  screens smallint,
  longest numeric(4,1),
  voice_takes smallint check (voice_takes between 0 and 2),
  brand text not null default 'ps' check (brand in ('ps', 'pc')),
  video_path text not null,
  clean_path text,
  poster_path text,
  size_bytes bigint,
  confirm jsonb not null default '[]',
  claims jsonb not null default '[]',
  posts jsonb not null,
  script text,
  log_line text,
  status text not null default 'waiting' check (status in ('waiting', 'approved', 'changes', 'rejected')),
  review_note text check (char_length(review_note) <= 3000),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  post_ids jsonb not null default '[]',
  created_at timestamptz not null default now()
);

create index if not exists studio_videos_workspace_status_idx on public.studio_videos(workspace_id, status, created_at desc);

alter table public.studio_workers enable row level security;
alter table public.studio_topics enable row level security;
alter table public.studio_videos enable row level security;

-- Finished videos, posters and the version without music. 50 MB matches the post-media bucket,
-- the Supabase free plan's file limit and what the worker compresses to.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('studio-videos', 'studio-videos', false, 52428800, array['video/mp4', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;
