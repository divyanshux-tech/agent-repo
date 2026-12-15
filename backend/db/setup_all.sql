-- Safar AI: the whole database in one script. This is the single source of truth for the schema.
-- Supabase → SQL Editor → New query → paste this file → Run.
-- Safe to re-run on an empty project and on one already set up: it creates what is missing and
-- brings older layouts up to date. The only things it removes are the retired table and columns
-- listed under "remove what no code uses", which nothing in the app reads or writes.
--
-- The backend talks to these tables with SUPABASE_SERVICE_KEY (service role), which bypasses RLS.
-- RLS is switched on with no public policies, so the public anon key can't read or change anything.
--
-- Which code uses what:
--   agent_threads, agent_messages       /api/v2/agent chat + voice history, free trial, memory (services/history.py)
--   users, trips, trip_requirements,    /chat planning pipeline (services/conversation/state_updater.py,
--   conversations, user_trip_memory       routers/history.py, services/memory_service.py)
--   trip_candidates                     travel / activity agents, replan, optimizer, booking
--   trip_cost_estimates                 expense agent → optimizer
--   trip_plans, selected_plans          optimizer → booking, itinerary, companion
--   trip_itineraries                    itinerary agent
--   bookings                            booking service (Razorpay)
--   trip_checklists, trip_documents,    post-booking companion, document upload + RAG
--   trip_document_chunks
--   hidden_gems (+ storage bucket     /api/v2/gems: traveller-shared hidden gems, read by the agents too
--     'hidden-gems')                    (services/gems_service.py)
--   safety_reviews                      /api/v2/safety: travellers' safety ratings (services/safety_service.py)
--   travel_diaries (+ bucket            /api/v2/diary: Safarnama photo diaries / reels
--     'travel-diaries')                 (services/diary_service.py)

create extension if not exists pgcrypto with schema extensions;   -- gen_random_uuid()
create extension if not exists vector   with schema extensions;   -- RAG embeddings
do $$ begin
  if exists (select 1 from pg_extension where extname = 'vector' and extnamespace = 'public'::regnamespace) then
    alter extension vector set schema extensions;
  end if;
end $$;

-- ── users & trips ───────────────────────────────────────────────────────────
create table if not exists public.users (
  id          text primary key,                       -- Clerk user id
  created_at  timestamptz default now()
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
  status             text default 'planning',         -- planning | review | selected_for_booking | booked | expired
  preferred_language text not null default 'en',
  title              text,
  is_pinned          boolean default false,
  is_archived        boolean default false,
  is_deleted         boolean default false,
  created_at         timestamptz default now(),
  updated_at         timestamptz default now()
);
alter table public.trips add column if not exists preferred_language text not null default 'en';
alter table public.trips add column if not exists title       text;
alter table public.trips add column if not exists is_pinned   boolean default false;
alter table public.trips add column if not exists is_archived boolean default false;
alter table public.trips add column if not exists is_deleted  boolean default false;
create index if not exists idx_trips_user_id on public.trips (user_id, updated_at desc);

create table if not exists public.trip_requirements (
  trip_id        uuid references public.trips(id) primary key,
  interests      text[] default '{}',
  constraints    jsonb default '{}',
  spending_style text default 'standard'
);

create table if not exists public.conversations (
  id         uuid default gen_random_uuid() primary key,
  trip_id    uuid references public.trips(id),
  role       text,                                     -- user | assistant
  content    text,
  language   text default 'en',
  created_at timestamptz default now()
);
create index if not exists idx_conversations_trip_id on public.conversations (trip_id, created_at);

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

-- ── planning ────────────────────────────────────────────────────────────────
-- Candidate ids (T1, H1, A1 ...) repeat across replans: old rows are kept with superseded_at set,
-- and only one live row per (trip, id) is allowed.
create table if not exists public.trip_candidates (
  row_id             uuid not null default gen_random_uuid() primary key,
  id                 text not null,                    -- T1, T2, H1, A1 ...
  trip_id            uuid not null references public.trips(id),
  type               text not null,                    -- flight | train | hotel | ACTIVITY
  provider           text,
  provider_reference text,
  data_json          jsonb not null,
  price_inr          int,
  expires_at         timestamptz,
  superseded_at      timestamptz,                      -- set on replan, not deleted
  created_at         timestamptz default now()
);
alter table public.trip_candidates add column if not exists created_at timestamptz default now();
do $$ begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'trip_candidates' and column_name = 'row_id') then
    alter table public.trip_candidates add column row_id uuid not null default gen_random_uuid();
    alter table public.trip_candidates drop constraint if exists trip_candidates_pkey;
    alter table public.trip_candidates add constraint trip_candidates_pkey primary key (row_id);
  end if;
end $$;
alter table public.trip_candidates alter column id drop default;
create unique index if not exists uq_trip_candidates_live_id on public.trip_candidates (trip_id, id) where superseded_at is null;
create index if not exists idx_trip_candidates_trip_live on public.trip_candidates (trip_id, type) where superseded_at is null;

create table if not exists public.trip_cost_estimates (
  trip_id                      uuid references public.trips(id) primary key,
  food_estimate_inr            int,
  local_transport_estimate_inr int,
  estimation_method            text,
  profile_level                text,                   -- budget | standard | premium
  confidence                   text                    -- low | medium | high
);

create table if not exists public.trip_plans (
  id                     uuid default gen_random_uuid() primary key,
  trip_id                uuid references public.trips(id),
  travel_candidate_id    text,
  hotel_candidate_id     text,
  activity_candidate_ids text[],
  estimated_total_inr    int,
  label                  text,
  composite_score        double precision,
  data_json              jsonb,                        -- full plan as returned by the optimizer
  superseded_at          timestamptz,
  created_at             timestamptz default now()
);
alter table public.trip_plans add column if not exists superseded_at   timestamptz;
alter table public.trip_plans add column if not exists composite_score double precision;
alter table public.trip_plans add column if not exists data_json       jsonb;
create index if not exists idx_trip_plans_trip_live on public.trip_plans (trip_id) where superseded_at is null;

create table if not exists public.selected_plans (
  trip_id     uuid references public.trips(id) primary key,
  plan_id     uuid references public.trip_plans(id),
  selected_at timestamptz default now()
);
create index if not exists idx_selected_plans_plan_id on public.selected_plans (plan_id);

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
create index if not exists idx_trip_itineraries_updated on public.trip_itineraries (updated_at desc);

-- ── bookings ────────────────────────────────────────────────────────────────
create table if not exists public.bookings (
  id                 uuid default gen_random_uuid() primary key,
  trip_id            uuid references public.trips(id),
  user_id            text references public.users(id),
  plan_id            uuid references public.trip_plans(id),
  component_type     text,
  provider           text,
  provider_reference text,
  final_price_inr    int,
  status             text,                             -- pending | confirmed | failed | cancelled
  document_url       text,                             -- Razorpay checkout url
  created_at         timestamptz default now()
);
alter table public.bookings add column if not exists user_id text references public.users(id);
alter table public.bookings add column if not exists plan_id uuid references public.trip_plans(id);
create index if not exists idx_bookings_trip_id on public.bookings (trip_id);
create index if not exists idx_bookings_user_id on public.bookings (user_id);
create index if not exists idx_bookings_plan_id on public.bookings (plan_id);

-- ── post-booking companion ──────────────────────────────────────────────────
create table if not exists public.trip_checklists (
  id         uuid default gen_random_uuid() primary key,
  trip_id    uuid not null references public.trips(id) on delete cascade,
  data_json  jsonb not null,
  language   text not null default 'en',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create index if not exists idx_trip_checklists_trip_id on public.trip_checklists (trip_id);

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
create index if not exists idx_trip_documents_trip_id on public.trip_documents (trip_id);

create table if not exists public.trip_document_chunks (
  id          uuid default gen_random_uuid() primary key,
  trip_id     uuid not null references public.trips(id) on delete cascade,
  document_id uuid not null references public.trip_documents(id) on delete cascade,
  chunk_text  text not null,
  embedding   extensions.vector(384),                  -- paraphrase-multilingual-MiniLM-L12-v2
  created_at  timestamptz default now()
);
create index if not exists idx_trip_document_chunks_trip_id on public.trip_document_chunks (trip_id);
create index if not exists idx_trip_document_chunks_doc     on public.trip_document_chunks (document_id);

-- ── chat + voice history (Clerk login, free trial) ──────────────────────────
create table if not exists public.agent_threads (
  id            uuid primary key,
  owner         text        not null,                  -- Clerk user id, or 'guest:<device id>'
  kind          text        not null check (kind in ('chat', 'voice')),
  title         text        not null default 'New conversation',
  last_message  text,
  guest_ip      text,                                  -- guest threads only (free-trial counting)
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
  results     jsonb,                                   -- cards shown with the answer (chat), tools used (voice)
  created_at  timestamptz not null default now()
);
create index if not exists agent_messages_thread_idx on public.agent_messages (thread_id, id);
create index if not exists agent_messages_owner_idx on public.agent_messages (owner);

-- ── hidden gems shared by travellers (/api/v2/gems, services/gems_service.py) ─
-- Shown on /hidden-gems, on destination pages near them, and to the chat + voice agents.
create table if not exists public.hidden_gems (
  id              uuid primary key default gen_random_uuid(),
  slug            text        not null unique,
  name            text        not null,
  state           text        not null,
  district        text,
  nearest_town    text,
  lat             double precision not null,
  lon             double precision not null,
  category        text        not null default 'other',
  tagline         text,
  description     text        not null,
  how_to_reach    text,
  best_months     int[]       not null default '{}',
  things_to_do    jsonb       not null default '[]',   -- [{title, note}]
  local_insights  jsonb       not null default '[]',   -- [text]
  review          jsonb       not null default '{}',   -- {rating 1-5, text, visited}
  safety          jsonb       not null default '{}',   -- {rating 1-5, standards{...}, notes}
  photos          jsonb       not null default '[]',   -- [{url, credit}]
  submitted_by    text,                                -- display name the traveller chose
  owner           text,                                -- Clerk user id or 'guest:<device id>'
  status          text        not null default 'published' check (status in ('published', 'pending', 'hidden')),
  helpful_count   int         not null default 0,
  report_count    int         not null default 0,
  created_at      timestamptz not null default now()
);
create index if not exists hidden_gems_state_idx on public.hidden_gems (lower(state)) where status = 'published';
create index if not exists hidden_gems_created_idx on public.hidden_gems (created_at desc);

-- public bucket for gem photos (uploads go through the backend with the service key)
insert into storage.buckets (id, name, public)
values ('hidden-gems', 'hidden-gems', true)
on conflict (id) do nothing;

-- ── safety reviews (Safety & SOS page, community_safety / share_safety_review tools) ──
create table if not exists public.safety_reviews (
  id            uuid primary key default gen_random_uuid(),
  place         text not null,
  state         text not null default '',
  lat           double precision,
  lon           double precision,
  rating        smallint not null check (rating between 1 and 5),
  women_safety  smallint check (women_safety between 1 and 5),
  scams         text not null default 'none' check (scams in ('none','minor','yes')),
  after_dark    text not null default 'careful' check (after_dark in ('fine','careful','avoid')),
  tips          text not null,
  author        text not null default '',
  owner         text,
  status        text not null default 'published' check (status in ('published','pending','hidden')),
  report_count  int not null default 0,
  created_at    timestamptz not null default now()
);
create index if not exists safety_reviews_state_idx on public.safety_reviews (lower(state)) where status = 'published';
create index if not exists safety_reviews_created_idx on public.safety_reviews (created_at desc);

-- ── Safarnama: photo diaries shared as reels (/safarnama, travel_diary tool) ──
create table if not exists public.travel_diaries (
  id          text primary key,                 -- 10-char share id
  title       text not null,
  travellers  text not null default '',
  story       text not null default '',
  style       text not null default 'reel',
  ratio       text not null default '9:16',
  track       text not null default 'raga',
  shots       jsonb not null default '[]'::jsonb, -- [{url, caption, place}]
  owner       text,
  views       int not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists travel_diaries_owner_idx on public.travel_diaries (owner, created_at desc);

insert into storage.buckets (id, name, public)
values ('travel-diaries', 'travel-diaries', true)
on conflict (id) do nothing;

-- ── remove what no code uses any more (older layouts) ───────────────────────
drop table if exists public.destination_shortlists;
alter table public.users             drop column if exists preference_profile;
alter table public.trip_requirements drop column if exists conversation_summary;
alter table public.bookings          drop column if exists confirmation_reference;
alter table public.trip_plans        drop column if exists sustainability_score;
alter table public.trip_plans        drop column if exists crowd_score;
alter table public.trip_plans        drop column if exists explanation;

-- ── keep updated_at current automatically ───────────────────────────────────
create or replace function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['trips','trip_itineraries','trip_checklists','trip_documents','user_trip_memory','agent_threads']
  loop
    execute format('drop trigger if exists trg_%1$s_updated_at on public.%1$I', t);
    execute format('create trigger trg_%1$s_updated_at before update on public.%1$I for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

-- ── row level security: backend only ────────────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array['users','trips','trip_requirements','trip_candidates','trip_cost_estimates','trip_plans',
    'selected_plans','trip_itineraries','bookings','user_trip_memory','conversations',
    'trip_checklists','trip_documents','trip_document_chunks','agent_threads','agent_messages','hidden_gems','safety_reviews','travel_diaries']
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;
