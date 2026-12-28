-- Service-only projections. Keep physical attempt numbers and daily access
-- bookkeeping intact, including for attempts saved before this migration.
create view public.mece_first_ranked_attempts with (security_invoker = true) as
select distinct on (a.user_id, a.case_id)
  a.id, a.user_id, a.case_id, a.submission_id, a.created_at, a.daily_date,
  a.counted_for_daily, s.score, c.type as case_type,
  (u.is_guest is false and u.is_admin is false and u.is_demo is not true) as visible
from public.case_attempts a
join public.submissions s on s.id = a.submission_id and s.user_id = a.user_id and s.case_id = a.case_id
join public.cases c on c.id = a.case_id
join public.users u on u.id = a.user_id
where s.ranked is true
order by a.user_id, a.case_id, a.attempt_number, a.created_at, a.id;

-- The public list, the count, and an individual's rank use the same pool.
-- Preserve the historic restored-account estimate ONLY for accounts with no rows.
create view public.mece_ranked_members with (security_invoker = true) as
select u.id,u.name,u.points,u.market,u.college_id,u.college_other,u.avatar_url,
       u.linkedin_url,u.show_linkedin,u.is_guest,u.is_admin,
       coalesce(n.scored, round(coalesce(u.points,0) / 62.0))::integer as scored_count
from public.users u left join (
  select user_id, count(*) filter(where ranked is true) as scored
  from public.submissions group by user_id
) n on n.user_id = u.id
where u.is_guest is false and u.is_admin is false and u.is_demo is not true
and coalesce(n.scored, round(coalesce(u.points,0) / 62.0)) >= 3;

revoke all on public.mece_first_ranked_attempts, public.mece_ranked_members from public, anon, authenticated;
grant select on public.mece_first_ranked_attempts, public.mece_ranked_members to service_role;
