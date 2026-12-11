-- Run once in Supabase → SQL Editor.
-- The whole second brain is one JSON document in one row (id = 'main').
create table if not exists public.app_state (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Only the server (service role key) can read or write it.
alter table public.app_state enable row level security;
