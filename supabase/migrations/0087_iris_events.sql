-- =====================================================================
-- Migration 0087: Iris product-intelligence event log.
--
-- Records every non-sensitive Iris interaction (questions, unmatched asks,
-- instant-matched asks, guide opens, helpful/unresolved votes, contact clicks)
-- so the team can see what users are doing and asking and improve the product.
--
-- Privacy: NO user_id, email, URL, phone number, OTP, token, or payment ID is
-- stored here; application code applies the SENSITIVE filter before insert.
-- Additive + idempotent: safe to run twice.
-- =====================================================================

create table if not exists public.iris_events (
  id             uuid primary key default gen_random_uuid(),
  event_type     text not null check (event_type in (
                   'opened', 'question', 'instant_question', 'guide_opened',
                   'vote', 'destination_clicked', 'contact_clicked',
                   'feedback_opened', 'feedback_sent'
                 )),
  market         text check (market in ('IN', 'US', 'EU')),
  page_topic     text,
  previous_topic text,
  topic          text,
  source         text,       -- primary | backup | local | instant
  helpful        boolean,    -- true = Yes, false = No
  unmatched      boolean not null default false,
  question       text,       -- sanitized, max 350 chars
  created_at     timestamptz not null default now()
);

create index if not exists iris_events_created_idx   on public.iris_events(created_at desc);
create index if not exists iris_events_unmatched_idx on public.iris_events(unmatched, created_at desc);
create index if not exists iris_events_type_idx      on public.iris_events(event_type, created_at desc);

alter table public.iris_events enable row level security;

-- SELECT: admins only. Inserts happen via service-role only (backend + API route).
drop policy if exists iris_events_select_admin on public.iris_events;
create policy iris_events_select_admin on public.iris_events for select
  using (exists (select 1 from public.users u where u.id = auth.uid() and u.is_admin));
