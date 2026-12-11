-- Run once in Supabase → SQL Editor.
-- The whole second brain is one JSON document in one row (id = 'main').
create table if not exists public.app_state (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Only the server (service role key) can read or write it.
alter table public.app_state enable row level security;

-- Daily safety net: the first save of each day keeps a copy of the data as it was before.
-- Restore by copying a row's data back into app_state. Safe to run this file again.
create table if not exists public.app_state_history (
  day date primary key,
  data jsonb not null,
  saved_at timestamptz not null default now()
);
alter table public.app_state_history enable row level security;

create or replace function public.snapshot_app_state() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.app_state_history (day, data)
  values ((now() at time zone 'Asia/Kolkata')::date, old.data)
  on conflict (day) do nothing;
  delete from public.app_state_history where day < (now() at time zone 'Asia/Kolkata')::date - 60;
  return new;
end $$;

drop trigger if exists app_state_snapshot on public.app_state;
create trigger app_state_snapshot before update on public.app_state
for each row execute function public.snapshot_app_state();
