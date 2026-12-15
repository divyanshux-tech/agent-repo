-- Chat + voice history per user, and guest free-trial counting.
-- Run once in Supabase → SQL Editor → New query → paste → Run. Safe to run again.
-- Only the backend touches these tables (with the service key); RLS is on with no public policies,
-- so the browser's anon key can never read anyone's history.

create table if not exists public.agent_threads (
  id            uuid primary key,
  owner         text        not null,                 -- Clerk user id, or 'guest:<device id>'
  kind          text        not null check (kind in ('chat', 'voice')),
  title         text        not null default 'New conversation',
  last_message  text,
  guest_ip      text,                                 -- only for guest threads (free-trial counting)
  is_deleted    boolean     not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists agent_threads_owner_idx on public.agent_threads (owner, updated_at desc);
create index if not exists agent_threads_guest_ip_idx on public.agent_threads (guest_ip, kind) where guest_ip is not null;

create table if not exists public.agent_messages (
  id          bigserial primary key,
  thread_id   uuid        not null references public.agent_threads (id) on delete cascade,
  owner       text        not null,
  role        text        not null check (role in ('user', 'assistant')),
  content     text        not null default '',
  results     jsonb,                                  -- cards shown with the answer (chat), tools used (voice)
  created_at  timestamptz not null default now()
);

create index if not exists agent_messages_thread_idx on public.agent_messages (thread_id, id);
create index if not exists agent_messages_owner_idx on public.agent_messages (owner);

alter table public.agent_threads  enable row level security;
alter table public.agent_messages enable row level security;
