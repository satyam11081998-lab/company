-- Repair installations that missed 0067. Never replace a live profile.
set local lock_timeout = '3s';
create table if not exists public.user_skill_profile (
  user_id uuid primary key references public.users(id) on delete cascade,
  profile jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.user_skill_profile enable row level security;
revoke all on public.user_skill_profile from public, anon, authenticated, service_role;
grant select on public.user_skill_profile to authenticated;
grant select, insert, update, delete on public.user_skill_profile to service_role;
drop policy if exists "own skill profile read" on public.user_skill_profile;
create policy "own skill profile read" on public.user_skill_profile
  for select to authenticated using ((select auth.uid()) = user_id);

-- Only a single unambiguous, non-empty submitted snapshot can be copied as-is.
-- Do not invent counters from scores or add possibly overlapping snapshots.
with snapshots as (
  select a.user_id, a.session_state->'profile' as p, s.created_at
  from public.attempts a
  join public.submissions s on s.id = a.submission_id
    and s.user_id = a.user_id and s.attempt_id = a.id
  join public.users u on u.id = a.user_id
  where a.status = 'submitted' and jsonb_typeof(a.session_state->'profile') = 'object'
), evidence as (
  select user_id, p, created_at, count(*) over (partition by user_id) as n
  from snapshots
  where jsonb_typeof(p->'skills') = 'object'
    and jsonb_typeof(p->'errors') = 'object'
    and jsonb_typeof(p->'modalities') = 'object'
    and jsonb_typeof(p->'independence') = 'object'
    and (p->'skills' <> '{}'::jsonb or p->'errors' <> '{}'::jsonb
      or p->'modalities' <> '{}'::jsonb or p->'independence' <> '{}'::jsonb)
)
insert into public.user_skill_profile (user_id, profile, updated_at)
select user_id, jsonb_build_object(
  'skills', p->'skills', 'errors', p->'errors',
  'modalities', p->'modalities', 'independence', p->'independence'
), created_at
from evidence
where n = 1 and created_at is not null
on conflict (user_id) do nothing;

notify pgrst, 'reload schema';
