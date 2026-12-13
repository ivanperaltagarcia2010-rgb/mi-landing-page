-- ═══════════════════════════════════════════════════════════════
-- Running Club — Supabase schema
-- Run this once in: Supabase dashboard → SQL Editor → New query.
-- Every table is protected by Row Level Security: each user can
-- only read and write their own rows.
-- ═══════════════════════════════════════════════════════════════

create table if not exists public.profiles (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- One generic shape for every collection: the app document lives in `data`.
do $$
declare t text;
begin
  foreach t in array array['activities', 'planned_sessions', 'recovery_logs', 'goals'] loop
    execute format($f$
      create table if not exists public.%1$I (
        user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
        id         text not null,
        data       jsonb not null default '{}'::jsonb,
        updated_at timestamptz not null default now(),
        deleted    boolean not null default false,
        primary key (user_id, id)
      );
      alter table public.%1$I enable row level security;
      drop policy if exists "own rows select" on public.%1$I;
      drop policy if exists "own rows insert" on public.%1$I;
      drop policy if exists "own rows update" on public.%1$I;
      drop policy if exists "own rows delete" on public.%1$I;
      create policy "own rows select" on public.%1$I for select using (auth.uid() = user_id);
      create policy "own rows insert" on public.%1$I for insert with check (auth.uid() = user_id);
      create policy "own rows update" on public.%1$I for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
      create policy "own rows delete" on public.%1$I for delete using (auth.uid() = user_id);
    $f$, t);
  end loop;
end $$;

alter table public.profiles enable row level security;
drop policy if exists "own profile select" on public.profiles;
drop policy if exists "own profile insert" on public.profiles;
drop policy if exists "own profile update" on public.profiles;
drop policy if exists "own profile delete" on public.profiles;
create policy "own profile select" on public.profiles for select using (auth.uid() = user_id);
create policy "own profile insert" on public.profiles for insert with check (auth.uid() = user_id);
create policy "own profile update" on public.profiles for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own profile delete" on public.profiles for delete using (auth.uid() = user_id);
