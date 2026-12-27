-- Run only against an isolated Supabase test database after migrations 0083 and 0084.
-- psql -X -v attempt_a=... -v attempt_b=... -f qa/practice-ownership.sql
-- Use two different test accounts with submitted, previously unreviewed attempts.
-- The test runner must be able to set the authenticated role in this database.
\set ON_ERROR_STOP on
begin;
set local statement_timeout = '10s';
select set_config('test.attempt_a', :'attempt_a'::uuid::text, true),
       set_config('test.attempt_b', :'attempt_b'::uuid::text, true);

do $$
declare
  a uuid := current_setting('test.attempt_a')::uuid;
  b uuid := current_setting('test.attempt_b')::uuid;
  owner_a uuid;
  owner_b uuid;
  source_a uuid;
  source_b uuid;
begin
  select user_id into strict owner_a from public.attempts where id=a and submission_id is not null;
  select user_id into strict owner_b from public.attempts where id=b and submission_id is not null;
  if owner_a is null or owner_b is null or owner_a=owner_b or
      exists (select 1 from public.practice_reviews where attempt_id in (a,b)) then
    raise exception 'Use two distinct test accounts and fresh submissions';
  end if;
  select id into strict source_a from public.attempt_messages
    where attempt_id=a and role='user' and kind <> 'recommendation' limit 1;
  select id into strict source_b from public.attempt_messages
    where attempt_id=b and role='user' and kind <> 'recommendation' limit 1;
  perform set_config('test.user_a',owner_a::text,true);
  perform set_config('test.user_b',owner_b::text,true);
  perform set_config('test.source_a',source_a::text,true);
  perform set_config('test.source_b',source_b::text,true);
  if has_table_privilege('anon','public.practice_reviews','SELECT') or
      has_table_privilege('anon','public.practice_check_events','SELECT') or
      has_any_column_privilege('anon','public.practice_reviews','INSERT') or
      has_any_column_privilege('anon','public.practice_check_events','INSERT') then
    raise exception 'Anonymous access is not expected';
  end if;
end $$;

set local role authenticated;
do $$
declare
  a uuid := current_setting('test.attempt_a')::uuid;
  b uuid := current_setting('test.attempt_b')::uuid;
  ua uuid := current_setting('test.user_a')::uuid;
  ub uuid := current_setting('test.user_b')::uuid;
  original timestamptz;
  changed timestamptz;
begin
  perform set_config('request.jwt.claim.sub',ua::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',ua,'role','authenticated')::text,true);
  if auth.uid() is distinct from ua then raise exception 'Invalid test identity A'; end if;
  begin
    insert into public.practice_reviews(attempt_id,user_id) values (b,ua);
    raise exception 'Accepted a review of someone else''s attempt';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.practice_reviews(attempt_id,user_id,revision_turn_id)
      values (a,ua,current_setting('test.source_b')::uuid);
    raise exception 'Accepted another conversation as a source';
  exception when insufficient_privilege then null; end;

  insert into public.practice_reviews(attempt_id,user_id,revision_turn_id,revision)
    values (a,ua,current_setting('test.source_a')::uuid,'Test note') returning updated_at into original;
  update public.practice_reviews set revision='Changed'
    where attempt_id=a and updated_at=original returning updated_at into changed;
  if changed is null or changed<=original then raise exception 'Version did not advance'; end if;
  update public.practice_reviews set revision='Stale tab' where attempt_id=a and updated_at=original;
  if found then raise exception 'Stale tab overwrote the latest review'; end if;
  insert into public.practice_check_events(attempt_id,action,task,answer)
    values (a,'first','demand-v1',10);
  begin
    insert into public.practice_check_events(attempt_id,action,task,answer)
      values (a,'first','demand-v1',99);
    raise exception 'Duplicate first answer';
  exception when unique_violation then null; end;
  begin
    update public.practice_check_events set answer=99 where attempt_id=a;
    raise exception 'First answer was editable';
  exception when insufficient_privilege then null; end;

  perform set_config('request.jwt.claim.sub',ub::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',ub,'role','authenticated')::text,true);
  if auth.uid() is distinct from ub then raise exception 'Invalid test identity B'; end if;
  if exists (select 1 from public.practice_reviews where attempt_id=a) or
      exists (select 1 from public.practice_check_events where attempt_id=a) then
    raise exception 'Second account can read private work';
  end if;
  update public.practice_reviews set revision='Other account' where attempt_id=a;
  if found then raise exception 'Second account can edit private work'; end if;
  delete from public.practice_reviews where attempt_id=a;
  if found then raise exception 'Second account can delete private work'; end if;
  begin
    insert into public.practice_check_events(attempt_id,action,task,answer)
      values (a,'hint','demand-v1',null);
    raise exception 'Second account can append a hint';
  exception when insufficient_privilege then null; end;

  perform set_config('request.jwt.claim.sub',ua::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',ua,'role','authenticated')::text,true);
  if not exists (select 1 from public.practice_check_events where attempt_id=a and answer=10) then
    raise exception 'Missing original first answer';
  end if;
  delete from public.practice_reviews where attempt_id=a and revision='Changed';
  if not found then raise exception 'Owner delete failed'; end if;
end $$;
reset role;
do $$
declare a uuid := current_setting('test.attempt_a')::uuid;
begin
  if exists (select 1 from public.practice_check_events where attempt_id=a) or
     not exists (select 1 from public.attempts where id=a and submission_id is not null) then
    raise exception 'Deleting a review should only remove the private working copy and its checks';
  end if;
end $$;
rollback;
