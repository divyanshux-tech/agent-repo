-- Nura AI: the whole database in one script.
-- Supabase → SQL Editor → New query → paste this file → Run.
-- Safe to run on an empty project AND on one that already has some of these tables:
-- everything is "if not exists", nothing is dropped, no data is deleted.
--
-- The backend talks to these tables with SUPABASE_SERVICE_KEY (service role), which bypasses RLS.
-- RLS is switched on with no public policies, so the public anon key in the browser can't read
-- anybody's trips, documents or chat history.

create extension if not exists pgcrypto;   -- gen_random_uuid()
create extension if not exists vector;     -- RAG embeddings

-- ── users & trips ───────────────────────────────────────────────────────────
create table if not exists public.users (
  id                 text primary key,                -- Clerk user id
  preference_profile jsonb default '{}',
  created_at         timestamptz default now()
);

create table if not exists public.trips (
  id                 uuid default gen_random_uuid() primary key,
  user_id            text references public.users(id),
  source             text,
  destination        text,
  travel_date        date,
  days               int,
  travellers         int,
  total_budget_inr   int,
  status             text default 'planning',        -- planning | review | selected_for_booking | booked | expired
  created_at         timestamptz default now(),
  updated_at         timestamptz default now()
);
alter table public.trips add column if not exists preferred_language text not null default 'en';
alter table public.trips add column if not exists title       text;
alter table public.trips add column if not exists is_pinned   boolean default false;
alter table public.trips add column if not exists is_archived boolean default false;
alter table public.trips add column if not exists is_deleted  boolean default false;

create table if not exists public.trip_requirements (
  trip_id              uuid references public.trips(id) primary key,
  interests            text[] default '{}',
  constraints          jsonb default '{}',
  spending_style       text default 'standard',
  conversation_summary text
);

-- ── planning ────────────────────────────────────────────────────────────────
create table if not exists public.trip_candidates (
  id                 text,                            -- T1, T2, H1, A1 ...
  trip_id            uuid references public.trips(id),
  type               text not null,                   -- FLIGHT | TRAIN | HOTEL | ACTIVITY
  provider           text,
  provider_reference text,
  data_json          jsonb not null,
  price_inr          int,
  expires_at         timestamptz,
  superseded_at      timestamptz,                     -- set on replan, not deleted
  primary key (id, trip_id)
);

create table if not exists public.trip_cost_estimates (
  trip_id                      uuid references public.trips(id) primary key,
  food_estimate_inr            int,
  local_transport_estimate_inr int,
  estimation_method            text,
  profile_level                text,                  -- budget | standard | premium
  confidence                   text                   -- low | medium | high
);

create table if not exists public.trip_plans (
  id                     uuid default gen_random_uuid() primary key,
  trip_id                uuid references public.trips(id),
  travel_candidate_id    text,
  hotel_candidate_id     text,
  activity_candidate_ids text[],
  estimated_total_inr    int,
  label                  text,
  sustainability_score   float,
  crowd_score            float,
  explanation            text,
  created_at             timestamptz default now()
);

create table if not exists public.selected_plans (
  trip_id     uuid references public.trips(id) primary key,
  plan_id     uuid references public.trip_plans(id),
  selected_at timestamptz default now()
);

create table if not exists public.destination_shortlists (
  session_id     text primary key,
  trip_id        uuid references public.trips(id),
  shortlist_json jsonb,
  generated_at   timestamptz default now()
);

create table if not exists public.trip_itineraries (
  trip_id                   uuid primary key references public.trips(id) on delete cascade,
  data_json                 jsonb not null,
  language                  text not null default 'en',
  total_estimated_spend_inr int not null,
  generation_attempts       int not null default 1,
  warnings                  text[] default '{}',
  created_at                timestamptz default now(),
  updated_at                timestamptz default now()
);
create index if not exists idx_trip_itineraries_updated on public.trip_itineraries(updated_at desc);

-- ── bookings & memory ───────────────────────────────────────────────────────
create table if not exists public.bookings (
  id                     uuid default gen_random_uuid() primary key,
  trip_id                uuid references public.trips(id),
  component_type         text,
  provider               text,
  provider_reference     text,
  final_price_inr        int,
  status                 text,                        -- pending | confirmed | failed | cancelled
  confirmation_reference text,
  document_url           text,
  created_at             timestamptz default now()
);
alter table public.bookings add column if not exists user_id text references public.users(id);
alter table public.bookings add column if not exists plan_id uuid references public.trip_plans(id);

create table if not exists public.user_trip_memory (
  id                 uuid default gen_random_uuid() primary key,
  user_id            text not null references public.users(id),
  trip_summary       jsonb not null default '[]'::jsonb,
  preference_profile jsonb,
  created_at         timestamptz default now(),
  updated_at         timestamptz default now()
);
alter table public.user_trip_memory add column if not exists created_at timestamptz default now();
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'user_trip_memory_user_id_key') then
    alter table public.user_trip_memory add constraint user_trip_memory_user_id_key unique (user_id);
  end if;
end $$;

create table if not exists public.conversations (
  id         uuid default gen_random_uuid() primary key,
  trip_id    uuid references public.trips(id),
  role       text,                                    -- user | assistant
  content    text,
  language   text default 'en',
  created_at timestamptz default now()
);

-- ── post-booking companion ──────────────────────────────────────────────────
create table if not exists public.trip_checklists (
  id         uuid default gen_random_uuid() primary key,
  trip_id    uuid not null references public.trips(id) on delete cascade,
  data_json  jsonb not null,
  language   text not null default 'en',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create index if not exists idx_trip_checklists_trip_id on public.trip_checklists(trip_id);

create table if not exists public.trip_documents (
  id                   uuid default gen_random_uuid() primary key,
  trip_id              uuid not null references public.trips(id) on delete cascade,
  booking_id           uuid,
  user_id              text not null,
  document_type        text not null,
  file_name            text not null,
  mime_type            text not null,
  cloudinary_public_id text not null,
  secure_url           text,
  source               text not null default 'user',
  created_at           timestamptz default now(),
  updated_at           timestamptz default now()
);
create index if not exists idx_trip_documents_trip_id on public.trip_documents(trip_id);

create table if not exists public.trip_document_chunks (
  id          uuid default gen_random_uuid() primary key,
  trip_id     uuid not null references public.trips(id) on delete cascade,
  document_id uuid not null references public.trip_documents(id) on delete cascade,
  chunk_text  text not null,
  embedding   vector(384),                            -- paraphrase-multilingual-MiniLM-L12-v2
  created_at  timestamptz default now()
);
create index if not exists idx_trip_document_chunks_trip_id on public.trip_document_chunks(trip_id);

-- ── chat + voice history (Clerk login, free trial) ──────────────────────────
create table if not exists public.agent_threads (
  id            uuid primary key,
  owner         text        not null,                 -- Clerk user id, or 'guest:<device id>'
  kind          text        not null check (kind in ('chat', 'voice')),
  title         text        not null default 'New conversation',
  last_message  text,
  guest_ip      text,                                 -- guest threads only (free-trial counting)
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

-- ── row level security: backend only ────────────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array['users','trips','trip_requirements','trip_candidates','trip_cost_estimates','trip_plans',
    'selected_plans','destination_shortlists','trip_itineraries','bookings','user_trip_memory','conversations',
    'trip_checklists','trip_documents','trip_document_chunks','agent_threads','agent_messages']
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;
