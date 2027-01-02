-- An edge retry must not record a second visit if the first response was lost.
-- Old writers can keep omitting ingest_id. Deploy before the new /api/track.
set local lock_timeout = '2s';
set local statement_timeout = '10s';
alter table public.page_events add column if not exists ingest_id uuid;
alter table public.user_actions add column if not exists ingest_id uuid;
create unique index if not exists page_events_ingest_id_key on public.page_events (ingest_id);
create unique index if not exists user_actions_ingest_id_key on public.user_actions (ingest_id);
notify pgrst, 'reload schema';
