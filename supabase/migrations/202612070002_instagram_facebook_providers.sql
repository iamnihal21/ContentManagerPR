-- Adds the Instagram-only and Facebook-Pages-only connection options next to the combined Meta login.
do $$
declare constraint_name text;
begin
  for constraint_name in
    select conname from pg_constraint
    where conrelid = 'public.social_connections'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%provider%'
  loop
    execute format('alter table public.social_connections drop constraint %I', constraint_name);
  end loop;
end $$;

alter table public.social_connections add constraint social_connections_provider_check
  check (provider in ('x', 'linkedin', 'meta', 'facebook', 'instagram', 'threads', 'google'));
