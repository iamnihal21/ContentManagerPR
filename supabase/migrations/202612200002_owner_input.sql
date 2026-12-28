-- The owner's own thoughts and files for a video, added while choosing the topic or checking the script.
alter table public.cstudio_content_items add column if not exists owner_input jsonb;
update storage.buckets set allowed_mime_types = (select array_agg(distinct type) from unnest(allowed_mime_types || array['application/pdf']) as type)
where id = 'content-studio-media';
