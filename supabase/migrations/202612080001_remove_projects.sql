-- Accounts replace projects: a post goes straight to the chosen connected accounts.
-- Posts no longer need a project, and deleting an old project must never delete its posts.
-- The projects tables are kept (unused) so existing data is not lost.
alter table public.posts alter column project_id drop not null;
alter table public.posts drop constraint if exists posts_project_id_fkey;
alter table public.posts add constraint posts_project_id_fkey
  foreign key (project_id) references public.projects(id) on delete set null;
