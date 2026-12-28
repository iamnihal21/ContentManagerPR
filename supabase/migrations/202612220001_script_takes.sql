-- Several scripts can be written at once and compared side by side before one is approved.
-- batch groups the takes written together (1 for the first writing, +1 per rewrite); angle is the creative angle a take was asked for.
alter table public.cstudio_scripts add column if not exists batch int;
alter table public.cstudio_scripts add column if not exists angle text;
update public.cstudio_scripts set batch = version where batch is null;
