-- Content studio (lib/content-studio). Independent of 202612190001_ai_studio.sql: every object here is
-- prefixed cstudio_. Social accounts, scheduled posts and published posts are NOT duplicated: the portal's
-- social_accounts, posts and post_targets stay the source of truth and cstudio_publications links to them.
-- Provider secrets are never stored here; they live in server environment variables.

create table if not exists public.cstudio_settings (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null unique references public.workspaces(id) on delete cascade,
  allocation jsonb not null, budgets jsonb not null, automation jsonb not null,
  regions text[] not null default '{IN}', languages text[] not null default '{English}',
  portal_project_id uuid references public.projects(id) on delete set null,
  youtube_privacy text not null default 'private' check (youtube_privacy in ('private', 'unlisted', 'public')),
  prompt_version_pins jsonb not null default '{}',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table if not exists public.cstudio_brands (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null, palette jsonb not null default '[]', logo_key text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table if not exists public.cstudio_products (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.cstudio_brands(id) on delete cascade,
  key text not null, name text not null, url text not null, summary text not null default '',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (workspace_id, key)
);

create table if not exists public.cstudio_brand_guidelines (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.cstudio_brands(id) on delete cascade,
  version int not null, guidelines text not null, active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (brand_id, version)
);

create table if not exists public.cstudio_research_sources (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  key text not null, name text not null, kind text not null check (kind in ('rss', 'internal', 'youtube', 'manual')),
  url text, trust text not null default 'medium' check (trust in ('low', 'medium', 'high')), enabled boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (workspace_id, key)
);

create table if not exists public.cstudio_trend_topics (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  topic text not null, source text not null, source_url text, region text not null, language text not null,
  keywords text[] not null default '{}', evidence text not null default '', signals jsonb not null default '{}',
  relevance numeric(4, 3) check (relevance between 0 and 1), suggested_angle text, suggested_objective text, suggested_product text,
  assessment_mode text, verification text not null check (verification in ('verified_source', 'trusted_source', 'unverified')),
  dedupe_key text not null, first_seen_at timestamptz not null, expires_at timestamptz,
  status text not null default 'new' check (status in ('new', 'planned', 'used', 'dismissed', 'expired')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (workspace_id, region, dedupe_key)
);
create index if not exists cstudio_topics_rank_idx on public.cstudio_trend_topics(workspace_id, status, relevance desc);

create table if not exists public.cstudio_strategy_versions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  version int not null, status text not null default 'proposed' check (status in ('proposed', 'applied', 'superseded', 'rejected')),
  window_hours int not null, summary text not null default '', hypotheses jsonb not null default '[]', proposed_experiments jsonb not null default '[]',
  comparisons jsonb not null default '[]', current_allocation jsonb not null, proposed_allocation jsonb not null, applied_allocation jsonb,
  applied_by text, applied_at timestamptz, sample_size int not null default 0, simulated boolean not null default false, mode text not null,
  previous_version_id uuid references public.cstudio_strategy_versions(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (workspace_id, version)
);

create table if not exists public.cstudio_creative_experiments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null, variable text not null, variants jsonb not null, "successMetric" text not null, platform text not null,
  status text not null default 'running' check (status in ('running', 'completed', 'cancelled')), assignments jsonb not null default '{}',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

-- One row per piece of content; `brief` is the validated content brief.
create table if not exists public.cstudio_content_items (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brief jsonb not null, title text not null,
  status text not null default 'brief' check (status in ('brief', 'storyboard', 'voice', 'drafting', 'draft_review', 'rendering',
    'quality_check', 'needs_changes', 'awaiting_approval', 'approved', 'scheduled', 'published', 'rejected', 'failed')),
  current_script_id uuid, spending_authorized boolean not null default false, spending_authorized_by text, created_by text,
  film jsonb, quality_report jsonb, error text, mode jsonb not null default '{}', estimated_cost_usd numeric(10, 4), plan_date date,
  strategy_version_id uuid references public.cstudio_strategy_versions(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists cstudio_content_status_idx on public.cstudio_content_items(workspace_id, status, created_at desc);

create table if not exists public.cstudio_scripts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  content_item_id uuid not null references public.cstudio_content_items(id) on delete cascade,
  version int not null, storyboard jsonb not null, issues jsonb not null default '[]',
  status text not null default 'draft' check (status in ('draft', 'approved', 'superseded')),
  prompt_version text not null, mode text not null, usage jsonb,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (content_item_id, version)
);

create table if not exists public.cstudio_media_assets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  content_item_id uuid references public.cstudio_content_items(id) on delete cascade,
  scene_id uuid, kind text not null, stage text, aspect text, storage_key text not null unique, content_type text not null,
  duration_seconds numeric(10, 3), width int, height int, size_bytes bigint not null, mode text not null,
  license jsonb, metadata jsonb not null default '{}',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists cstudio_assets_item_idx on public.cstudio_media_assets(content_item_id, kind);
create index if not exists cstudio_assets_library_idx on public.cstudio_media_assets(workspace_id, created_at desc);

create table if not exists public.cstudio_scenes (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  content_item_id uuid not null references public.cstudio_content_items(id) on delete cascade,
  script_id uuid not null references public.cstudio_scripts(id) on delete cascade,
  scene_number int not null, data jsonb not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (script_id, scene_number)
);

create table if not exists public.cstudio_generation_costs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  content_item_id uuid references public.cstudio_content_items(id) on delete set null,
  provider text not null, operation text not null, amount_usd numeric(10, 4) not null check (amount_usd >= 0), estimated_live_usd numeric(10, 4),
  status text not null check (status in ('reserved', 'committed', 'refunded')), mock boolean not null default false,
  idempotency_key text not null, metadata jsonb not null default '{}',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (workspace_id, idempotency_key)
);
create index if not exists cstudio_costs_day_idx on public.cstudio_generation_costs(workspace_id, created_at) where status <> 'refunded';

create table if not exists public.cstudio_content_variants (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  content_item_id uuid not null references public.cstudio_content_items(id) on delete cascade,
  aspect text not null check (aspect in ('9:16', '16:9', '1:1', '4:5')), platforms text[] not null,
  video_asset_id uuid not null references public.cstudio_media_assets(id) on delete restrict,
  thumbnail_asset_id uuid references public.cstudio_media_assets(id) on delete set null, subtitle_asset_id uuid references public.cstudio_media_assets(id) on delete set null,
  copy jsonb not null, status text not null default 'draft' check (status in ('draft', 'superseded')),
  post_id uuid, publish_mode text, scheduled_for timestamptz, quality jsonb,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists cstudio_variants_item_idx on public.cstudio_content_variants(content_item_id);

create table if not exists public.cstudio_publications (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  content_item_id uuid not null references public.cstudio_content_items(id) on delete cascade,
  variant_id uuid not null references public.cstudio_content_variants(id) on delete cascade,
  platform text not null check (platform in ('instagram', 'facebook', 'youtube', 'threads', 'x')),
  mode text not null check (mode in ('portal', 'youtube_direct', 'manual', 'mock')),
  status text not null check (status in ('scheduled', 'publishing', 'published', 'failed', 'manual_pending', 'cancelled')),
  scheduled_for timestamptz not null, post_id uuid references public.posts(id) on delete set null, provider_post_id text, published_at timestamptz, error text,
  social_account_ids jsonb not null default '[]', approver_user_id text, idempotency_key text not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (workspace_id, idempotency_key) -- one publication per variant and platform, ever
);
create index if not exists cstudio_publications_calendar_idx on public.cstudio_publications(workspace_id, scheduled_for);

create table if not exists public.cstudio_approval_records (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  content_item_id uuid not null references public.cstudio_content_items(id) on delete cascade,
  stage text not null check (stage in ('storyboard', 'drafts', 'final')), decision text not null, actor_type text not null, actor_id text not null,
  notes text not null default '', spend_authorized boolean, details jsonb not null default '{}',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table if not exists public.cstudio_analytics_snapshots (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  publication_id uuid not null references public.cstudio_publications(id) on delete cascade,
  content_item_id uuid not null references public.cstudio_content_items(id) on delete cascade,
  platform text not null, interval_hours int not null, metrics jsonb not null, source text not null check (source in ('platform', 'simulated')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (publication_id, interval_hours)
);

-- First-party conversions. No IP addresses or raw visitor ids: anonymous_id_hash is a one-way hash.
create table if not exists public.cstudio_conversion_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  event text not null, utm_source text, utm_campaign text, utm_content text, product text,
  variant_id uuid references public.cstudio_content_variants(id) on delete set null, content_item_id uuid references public.cstudio_content_items(id) on delete set null,
  anonymous_id_hash text, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists cstudio_conversions_variant_idx on public.cstudio_conversion_events(variant_id);

create table if not exists public.cstudio_agent_keys (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null, key_hash text not null unique, key_prefix text not null, scopes text[] not null,
  created_by text, last_used_at timestamptz, expires_at timestamptz, revoked_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table if not exists public.cstudio_audit_logs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  actor_type text not null, actor_id text not null, actor_label text, action text not null, entity text, entity_id text, details jsonb not null default '{}',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists cstudio_audit_recent_idx on public.cstudio_audit_logs(workspace_id, created_at desc);

create table if not exists public.cstudio_automation_jobs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  type text not null, status text not null default 'queued' check (status in ('queued', 'running', 'succeeded', 'failed', 'dead', 'cancelled', 'cancel_requested')),
  payload jsonb not null default '{}', result jsonb, idempotency_key text not null,
  content_item_id uuid references public.cstudio_content_items(id) on delete cascade,
  attempts int not null default 0, max_attempts int not null default 3, run_after timestamptz not null default now(),
  locked_by text, locked_until timestamptz, last_error text, priority int not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (workspace_id, idempotency_key)
);
create index if not exists cstudio_jobs_runnable_idx on public.cstudio_automation_jobs(type, run_after) where status in ('queued', 'running');
create index if not exists cstudio_jobs_item_idx on public.cstudio_automation_jobs(content_item_id, created_at desc);

-- Same rule as the rest of the portal: RLS on, no client grants. Only server code holding the service
-- role reaches these tables, after checking workspace membership.
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename like 'cstudio\_%' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;

-- Leases runnable jobs. An expired lease (crashed worker) makes a job claimable again. The advisory lock
-- serializes claims so per-type concurrency limits hold across workers.
create or replace function public.cstudio_claim_jobs(p_worker text, p_types text[], p_limit int, p_lease_seconds int, p_concurrency jsonb)
returns setof public.cstudio_automation_jobs
language plpgsql set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('cstudio_claim_jobs'));
  return query
  with running as (
    select j.type, count(*) as n from public.cstudio_automation_jobs j where j.status = 'running' and j.locked_until > now() group by j.type
  ), candidates as (
    select j.id, j.type, j.priority, j.run_after, row_number() over (partition by j.type order by j.priority desc, j.run_after) as rank
    from public.cstudio_automation_jobs j
    where j.type = any(p_types) and j.run_after <= now() and (j.status = 'queued' or (j.status = 'running' and j.locked_until <= now()))
  ), chosen as (
    select c.id from candidates c left join running r on r.type = c.type
    where c.rank + coalesce(r.n, 0) <= coalesce((p_concurrency ->> c.type)::int, 2)
    order by c.priority desc, c.run_after limit p_limit
  )
  update public.cstudio_automation_jobs j
  set status = 'running', locked_by = p_worker, locked_until = now() + make_interval(secs => p_lease_seconds), attempts = j.attempts + 1, updated_at = now()
  from chosen where j.id = chosen.id returning j.*;
end;
$$;

-- Checks both caps and records the reservation in one transaction, serialized per workspace.
create or replace function public.cstudio_reserve_spend(p_workspace uuid, p_content_item uuid, p_provider text, p_operation text, p_amount numeric,
  p_key text, p_per_video_cap numeric, p_daily_cap numeric, p_day_start timestamptz)
returns jsonb
language plpgsql set search_path = ''
as $$
declare existing uuid; today numeric; video numeric; new_id uuid;
begin
  if p_amount is null or p_amount < 0 then raise exception 'Invalid spend amount'; end if;
  perform pg_advisory_xact_lock(hashtext('cstudio_spend:' || p_workspace::text));
  select id into existing from public.cstudio_generation_costs where workspace_id = p_workspace and idempotency_key = p_key;
  if existing is not null then return jsonb_build_object('ok', true, 'cost_id', existing, 'reused', true); end if;
  select coalesce(sum(amount_usd), 0) into today from public.cstudio_generation_costs
    where workspace_id = p_workspace and status <> 'refunded' and created_at >= p_day_start;
  if today + p_amount > p_daily_cap then
    return jsonb_build_object('ok', false, 'reason', format('Daily budget of $%s would be exceeded ($%s already used).', round(p_daily_cap, 2), round(today, 2)));
  end if;
  if p_content_item is not null then
    select coalesce(sum(amount_usd), 0) into video from public.cstudio_generation_costs
      where workspace_id = p_workspace and content_item_id = p_content_item and status <> 'refunded';
    if video + p_amount > p_per_video_cap then
      return jsonb_build_object('ok', false, 'reason', format('Per-video budget of $%s would be exceeded ($%s already used).', round(p_per_video_cap, 2), round(video, 2)));
    end if;
  end if;
  insert into public.cstudio_generation_costs (workspace_id, content_item_id, provider, operation, amount_usd, status, idempotency_key)
  values (p_workspace, p_content_item, p_provider, p_operation, p_amount, 'reserved', p_key) returning id into new_id;
  return jsonb_build_object('ok', true, 'cost_id', new_id, 'reused', false);
end;
$$;

revoke all on function public.cstudio_claim_jobs(text, text[], int, int, jsonb) from public, anon, authenticated;
revoke all on function public.cstudio_reserve_spend(uuid, uuid, text, text, numeric, text, numeric, numeric, timestamptz) from public, anon, authenticated;
grant execute on function public.cstudio_claim_jobs(text, text[], int, int, jsonb) to service_role;
grant execute on function public.cstudio_reserve_spend(uuid, uuid, text, text, numeric, text, numeric, numeric, timestamptz) to service_role;

-- Private bucket for generated media. Finished videos are copied to the portal's post-media bucket on scheduling.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('content-studio-media', 'content-studio-media', false, 524288000,
  array['image/jpeg', 'image/png', 'video/mp4', 'audio/mpeg', 'audio/wav', 'audio/mp4', 'application/x-subrip', 'text/javascript'])
on conflict (id) do nothing;
