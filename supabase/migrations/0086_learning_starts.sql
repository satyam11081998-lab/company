-- Service-only. Attempts keep their original numbering, daily and bank rules.
create table public.mece_invites (
  user_id uuid primary key references public.users(id) on delete cascade,
  code uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now()
);
create table public.mece_referrals (
  invitee_id uuid primary key references public.users(id) on delete cascade,
  inviter_id uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  earned_at timestamptz,
  check (inviter_id <> invitee_id)
);
create index mece_referrals_sender on public.mece_referrals(inviter_id);
-- One reusable provider order per first purchase, including across tabs.
create table public.mece_friend_orders (
  user_id uuid primary key references public.mece_referrals(invitee_id) on delete cascade,
  reservation uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now(),
  plan text not null,
  order_id text unique,
  amount integer not null check(amount > 0)
);
create table public.mece_learning_starts (
  attempt_id uuid primary key,
  user_id uuid not null references public.users(id) on delete cascade
);
create index mece_learning_owner on public.mece_learning_starts(user_id);
alter table public.mece_invites enable row level security;
alter table public.mece_referrals enable row level security;
alter table public.mece_friend_orders enable row level security;
alter table public.mece_learning_starts enable row level security;
revoke all on public.mece_invites,public.mece_referrals,public.mece_friend_orders,public.mece_learning_starts from public,anon,authenticated;
grant select,insert,update,delete on public.mece_invites,public.mece_referrals,public.mece_friend_orders,public.mece_learning_starts to service_role;

-- The visit timestamp is signed by the app before signup. Only service can call.
create function public.mece_accept_invite(p_user_id uuid,p_code uuid,p_visit timestamptz)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  insert into public.mece_referrals(invitee_id,inviter_id)
  select u.id,i.user_id from public.mece_invites i
    join public.users u on u.id=p_user_id
    join public.users sender on sender.id=i.user_id
    join auth.users a on a.id=u.id join auth.users b on b.id=i.user_id
  where i.code=p_code and u.id<>i.user_id and i.created_at<=p_visit
    and a.created_at>=p_visit and p_visit>=now()-interval '7 days'
    and a.email_confirmed_at is not null and b.email_confirmed_at is not null
    and not u.is_guest and not u.is_admin and u.is_demo is not true
    and not sender.is_guest and not sender.is_admin and sender.is_demo is not true
    and replace(regexp_replace(lower(a.email),'[+][^@]*@','@'),'.','')
        <> replace(regexp_replace(lower(b.email),'[+][^@]*@','@'),'.','')
    and not exists(select 1 from public.submissions s where s.user_id=u.id)
    and not exists(select 1 from public.payments p where p.user_id=u.id)
  on conflict do nothing;
  return found;
end $$;

-- Award once, from the persisted conversation, without rewarding abandoned,
-- imported or invalid attempts. An award has no dependency on a future retry.
create function public.mece_finish_referral() returns trigger language plpgsql set search_path='' as $$
begin
  update public.mece_referrals r set earned_at=now()
  where r.invitee_id=new.user_id and r.earned_at is null and new.created_at>=r.created_at
    and new.claimed_from_user_id is null and exists (
      select 1 from public.submissions s join public.cases c on c.id=s.case_id
      where s.id=new.submission_id and s.attempt_id=new.id and s.user_id=new.user_id
        and s.case_id=new.case_id and c.owner_id is null and c.unlisted is not true
        and c.type not in ('guesstimate','market_sizing')
        and s.feedback_json->'validity'->>'verdict'='valid'
    );
  return new;
end $$;
create trigger mece_finish_referral after update of status on public.attempts
for each row when (new.status='submitted' and old.status='active')
execute function public.mece_finish_referral();

create function public.mece_learning_balance(p_user_id uuid)
returns table(used integer,bonus integer,remaining integer,friend_offer boolean,waiting boolean)
language sql volatile set search_path='' as $$
  with usage as (select count(*)::integer n from public.mece_learning_starts where user_id=p_user_id),
  earned as (select least(count(*) filter(where inviter_id=p_user_id and earned_at is not null),2)::integer
                 +count(*) filter(where invitee_id=p_user_id and earned_at is not null)::integer b,
      bool_or(invitee_id=p_user_id and earned_at is not null) is true unlocked,
      bool_or(invitee_id=p_user_id and earned_at is null) is true pending
      from public.mece_referrals where inviter_id=p_user_id or invitee_id=p_user_id)
  select n,b,greatest(0,2+b-n),unlocked and not exists(
    select 1 from public.payments where user_id=p_user_id and status in ('paid','refunded')
  ) and exists(select 1 from public.users where id=p_user_id and subscription_started_at is null),
  pending from usage,earned
$$;

create function public.mece_record_learning_start() returns trigger language plpgsql set search_path='' as $$
begin
  if tg_op='UPDATE' then
    update public.mece_learning_starts set user_id=new.user_id where attempt_id=new.id;
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text,86));
  if (select remaining from public.mece_learning_balance(new.user_id)) <= 0 then
    raise exception 'MECE_LEARNING_LIMIT';
  end if;
  insert into public.mece_learning_starts(attempt_id,user_id) values(new.id,new.user_id);
  return new;
end $$;
revoke all on function public.mece_learning_balance(uuid),public.mece_accept_invite(uuid,uuid,timestamptz),
  public.mece_finish_referral(),public.mece_record_learning_start() from public,anon,authenticated;
grant execute on function public.mece_learning_balance(uuid),public.mece_accept_invite(uuid,uuid,timestamptz),
  public.mece_finish_referral(),public.mece_record_learning_start() to service_role;

-- Start and backfill atomically. Earlier rows predate explicit mode selection.
-- Nobody starts in debt even if they used more than two before launch.
create trigger mece_record_learning after insert on public.attempts
for each row when (new.tier_at_start='free' and new.teaching_policy='coached')
execute function public.mece_record_learning_start();
create trigger mece_move_learning after update of user_id on public.attempts
for each row when (new.user_id is distinct from old.user_id)
execute function public.mece_record_learning_start();
insert into public.mece_learning_starts(attempt_id,user_id)
select id,user_id from (
 select id,user_id,row_number() over(partition by user_id order by created_at,id) n
 from public.attempts where tier_at_start='free' and teaching_policy='coached'
 and created_at >= timestamptz '2026-11-02 00:00+00'
) a where n<=2;

-- An unbound reservation can be retried after an interrupted provider request.
-- Once a provider order is returned it is reused, even if checkout is dismissed.
create function public.mece_reserve_friend_order(p_user_id uuid,p_plan text,p_amount integer)
returns table(claim uuid,existing_order text)
language plpgsql set search_path='' as $$
declare r public.mece_friend_orders;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text,87));
  if p_plan !~ '^(INR|USD)/(lite|pro)/(monthly|quarter)$'
     or p_amount<=0 or not (select friend_offer from public.mece_learning_balance(p_user_id)) then
    return;
  end if;
  delete from public.mece_friend_orders where user_id=p_user_id and order_id is null
    and created_at<now()-interval '5 minutes';
  select * into r from public.mece_friend_orders where user_id=p_user_id;
  if found then
    if r.plan=p_plan and r.amount=p_amount and r.order_id is not null then
      return query select r.reservation,r.order_id;
    end if;
    return;
  end if;
  insert into public.mece_friend_orders(user_id,plan,amount) values(p_user_id,p_plan,p_amount) returning * into r;
  return query select r.reservation,null::text;
end $$;
revoke all on function public.mece_reserve_friend_order(uuid,text,integer) from public,anon,authenticated;
grant execute on function public.mece_reserve_friend_order(uuid,text,integer) to service_role;
