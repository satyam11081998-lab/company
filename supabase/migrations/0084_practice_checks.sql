-- Run after 0083. One hint, one first answer and one successful retry at
-- most. No transcript content, score, CV, or extra user identity is copied.
begin;
create table if not exists public.practice_check_events (
  attempt_id uuid not null references public.practice_reviews(attempt_id) on delete cascade,
  action text not null check (action in ('hint', 'first', 'retry')),
  task text not null check (task in ('capacity-v1', 'demand-v1', 'margin-v1', 'decision-v1')),
  answer integer,
  created_at timestamptz not null default clock_timestamp(),
  primary key (attempt_id, action),
  check ((action = 'hint' and answer is null) or
         (action <> 'hint' and answer is not null and answer between 0 and 1000000))
);

alter table public.practice_check_events enable row level security;
revoke all on public.practice_check_events from public, anon, authenticated;
grant select, insert (attempt_id, action, task, answer)
  on public.practice_check_events to authenticated;

drop policy if exists own_practice_check on public.practice_check_events;
create policy own_practice_check on public.practice_check_events for all to authenticated
  using (exists (
    select 1 from public.practice_reviews r
    where r.attempt_id = practice_check_events.attempt_id and r.user_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.practice_reviews r
    where r.attempt_id = practice_check_events.attempt_id and r.user_id = (select auth.uid())
  ));

-- A private self-check never changes rank, paid access or a graded submission.
notify pgrst, 'reload schema';
commit;
