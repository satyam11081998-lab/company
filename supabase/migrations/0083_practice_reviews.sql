-- A separate, private working copy. Never update attempts, submissions or points.
begin;
create table if not exists public.practice_reviews (
  attempt_id uuid primary key references public.attempts(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  draft jsonb not null default '{}'::jsonb
    check (jsonb_typeof(draft) = 'object' and octet_length(draft::text) <= 65536),
  revision text not null default '' check (char_length(revision) <= 1200),
  updated_at timestamptz not null default now()
);
-- A revision can refer to one of the owner's actual turns. Never copy the
-- transcript into the working draft or assume a turn based on proximity.
alter table public.practice_reviews add column if not exists revision_turn_id uuid;

-- Only the database assigns a version. Client clock skew or two edits in the
-- same millisecond must never let an old tab overwrite a newer revision.
create or replace function public.stamp_practice_review()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    new.updated_at := greatest(clock_timestamp(), old.updated_at + interval '1 microsecond');
  else
    new.updated_at := clock_timestamp();
  end if;
  return new;
end;
$$;
drop trigger if exists stamp_practice_review on public.practice_reviews;
create trigger stamp_practice_review before insert or update on public.practice_reviews
  for each row execute function public.stamp_practice_review();

alter table public.practice_reviews enable row level security;
revoke all on public.practice_reviews from public, anon, authenticated;
grant select, delete, insert (attempt_id, user_id, draft, revision, revision_turn_id),
  update (draft, revision, revision_turn_id) on public.practice_reviews to authenticated;

drop policy if exists own_practice_review on public.practice_reviews;
create policy own_practice_review on public.practice_reviews for all to authenticated
  using (user_id = (select auth.uid()) and exists (
    select 1 from public.attempts a
    where a.id = practice_reviews.attempt_id and a.user_id = (select auth.uid())
      and a.submission_id is not null
  ))
  with check (user_id = (select auth.uid()) and exists (
    select 1 from public.attempts a
    where a.id = practice_reviews.attempt_id and a.user_id = (select auth.uid())
      and a.submission_id is not null
  ) and (revision_turn_id is null or exists (
    select 1 from public.attempt_messages m
    where m.id = practice_reviews.revision_turn_id and m.attempt_id = practice_reviews.attempt_id
      and m.role = 'user' and m.kind <> 'recommendation'
  )));
create index if not exists practice_reviews_recent on public.practice_reviews (user_id, updated_at desc);
notify pgrst, 'reload schema';
commit;
