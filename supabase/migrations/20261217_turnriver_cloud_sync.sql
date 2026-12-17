-- TurnRiver Optional Cross-Device Cloud Sync Schema (Supabase Postgres + Strict RLS)
-- Stores opt-in user club profile snapshots (turnriver_club_v1) and chunked JSONB hand archive batches.
-- Zero-account local-first mode requires none of these tables; they activate only for signed-in users.

-- 1. Club Profile Table (one lean row per authenticated user)
create table if not exists public.club_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  schema_version smallint not null default 1 check (schema_version = 1),
  profile_json jsonb not null check (jsonb_typeof(profile_json) = 'object'),
  profile_updated_at bigint not null check (profile_updated_at >= 0),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

comment on table public.club_profiles is
  'Opt-in cross-device snapshot of TurnRiver turnriver_club_v1 state (bankroll, preferences, XP, puzzles, matchHistory).';

-- 2. Chunked Hand Archive Batches Table (<= 100 ArchivedHandRecord v1 entries per JSONB row)
create table if not exists public.hand_archive_batches (
  user_id uuid not null references auth.users(id) on delete cascade,
  batch_key text not null check (char_length(batch_key) between 4 and 48),
  schema_version smallint not null default 1 check (schema_version = 1),
  hand_count integer not null check (hand_count >= 0 and hand_count <= 250),
  min_played_at bigint not null default 0 check (min_played_at >= 0),
  max_played_at bigint not null default 0 check (max_played_at >= 0),
  checksum text not null check (char_length(checksum) between 1 and 64),
  hands_json jsonb not null check (jsonb_typeof(hands_json) = 'array'),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  primary key (user_id, batch_key)
);

comment on table public.hand_archive_batches is
  'Chunked JSONB batches of ArchivedHandRecord v1 records partitioned by UTC month (YYYY-MM#NN) for fast incremental cloud sync.';

create index if not exists idx_hand_archive_batches_user_max_played
  on public.hand_archive_batches (user_id, max_played_at desc);

-- 3. Automatic updated_at maintenance trigger
create or replace function public.turnriver_touch_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_club_profiles_updated_at on public.club_profiles;
create trigger trg_club_profiles_updated_at
  before update on public.club_profiles
  for each row execute function public.turnriver_touch_updated_at();

drop trigger if exists trg_hand_archive_batches_updated_at on public.hand_archive_batches;
create trigger trg_hand_archive_batches_updated_at
  before update on public.hand_archive_batches
  for each row execute function public.turnriver_touch_updated_at();

-- 4. Lock down permissions & enable strict Row-Level Security (owner-only access)
revoke all on public.club_profiles from anon, public;
revoke all on public.hand_archive_batches from anon, public;

grant select, insert, update, delete on public.club_profiles to authenticated;
grant select, insert, update, delete on public.hand_archive_batches to authenticated;

alter table public.club_profiles enable row level security;
alter table public.hand_archive_batches enable row level security;

drop policy if exists "club_profiles_select_own" on public.club_profiles;
create policy "club_profiles_select_own"
  on public.club_profiles
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "club_profiles_insert_own" on public.club_profiles;
create policy "club_profiles_insert_own"
  on public.club_profiles
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "club_profiles_update_own" on public.club_profiles;
create policy "club_profiles_update_own"
  on public.club_profiles
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "club_profiles_delete_own" on public.club_profiles;
create policy "club_profiles_delete_own"
  on public.club_profiles
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "hand_archive_batches_select_own" on public.hand_archive_batches;
create policy "hand_archive_batches_select_own"
  on public.hand_archive_batches
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "hand_archive_batches_insert_own" on public.hand_archive_batches;
create policy "hand_archive_batches_insert_own"
  on public.hand_archive_batches
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "hand_archive_batches_update_own" on public.hand_archive_batches;
create policy "hand_archive_batches_update_own"
  on public.hand_archive_batches
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "hand_archive_batches_delete_own" on public.hand_archive_batches;
create policy "hand_archive_batches_delete_own"
  on public.hand_archive_batches
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);
