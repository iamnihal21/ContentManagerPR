-- The video flow changed on 2026-12-30: the owner writes "go" in the claude.ai PropShort Project, Claude makes the
-- video there and sends it to the Inbox through the portal connector (or the owner drops Claude's files into the Inbox).
-- The owner still approves every post. The topic list and the computer worker of 202612290001 are gone.
-- Only trusted server code with the service role reads or writes these tables: no client policies.

-- One claude.ai connector per workspace. Its key is part of the connector address; the portal keeps only the hash.
create table if not exists public.studio_connectors (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null unique references public.workspaces(id) on delete cascade,
  token_hash text not null unique,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
alter table public.studio_connectors enable row level security;

-- Videos no longer belong to a topic. Each upload is one Inbox entry, so sending the same upload twice is refused.
alter table public.studio_videos drop column if exists topic_id;
alter table public.studio_videos add column if not exists upload_id uuid unique;
alter table public.studio_videos add column if not exists source text not null default 'claude' check (source in ('claude', 'upload'));

drop table if exists public.studio_topics;
drop table if exists public.studio_workers;

-- Videos keep Claude's original quality and live in Backblaze B2 (one file each, no 50 MB limit); the paths below
-- are keys in that bucket. Two weeks after a video leaves the Inbox, the cleanup job deletes its files and notes when.
alter table public.studio_videos add column if not exists files_deleted_at timestamptz;

-- "replaced": the owner asked for changes and Claude has sent the fixed version, so the request is closed.
alter table public.studio_videos drop constraint if exists studio_videos_status_check;
alter table public.studio_videos add constraint studio_videos_status_check check (status in ('waiting', 'approved', 'changes', 'rejected', 'replaced'));
