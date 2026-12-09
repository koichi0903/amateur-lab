alter table public.myfans_creators
  add column if not exists roster_role text
    check (roster_role is null or roster_role in ('primary16', 'reference4'));

-- The roster classification is independent of is_active. Inactive creators stay
-- inactive for public activation while remaining eligible for daily observation.
update public.myfans_creators
set roster_role = case
  when regexp_replace(regexp_replace(myfans_url, '[?#].*$', ''), '^.*/', '') in (
    'maskdeHAME', 'fanzazz', 'kuzu_v0', 'alain', '_072q', 'jukiya_erotame',
    'airi_yanooo', 'Runa_06', 'dwa8jt', 'adult_circle', 'kuritinty', 'msr_466',
    'japan_taishi', 'hentaicouplejp', 'aijin_boshu', 'pjseibai'
  ) then 'primary16'
  when regexp_replace(regexp_replace(myfans_url, '[?#].*$', ''), '^.*/', '') in (
    'Retsu_dao', 'legend_road', 'tuki_1154', 'Ura_skj'
  ) then 'reference4'
  else roster_role
end
where regexp_replace(regexp_replace(myfans_url, '[?#].*$', ''), '^.*/', '') in (
  'maskdeHAME', 'fanzazz', 'kuzu_v0', 'alain', '_072q', 'jukiya_erotame',
  'airi_yanooo', 'Runa_06', 'dwa8jt', 'adult_circle', 'kuritinty', 'msr_466',
  'japan_taishi', 'hentaicouplejp', 'aijin_boshu', 'pjseibai', 'Retsu_dao',
  'legend_road', 'tuki_1154', 'Ura_skj'
);

create index if not exists myfans_creators_roster_role_idx
  on public.myfans_creators (roster_role, id)
  where roster_role is not null;

create table if not exists public.myfans_public_work_daily_snapshots (
  id bigint generated always as identity primary key,
  snapshot_date date not null,
  creator_id bigint not null references public.myfans_creators(id) on delete cascade,
  external_work_key text not null,
  title text not null default '',
  work_url text not null,
  price integer check (price is null or price >= 0),
  is_on_sale boolean,
  view_count bigint check (view_count is null or view_count >= 0),
  likes_count bigint check (likes_count is null or likes_count >= 0),
  saves_count bigint check (saves_count is null or saves_count >= 0),
  field_notes jsonb not null default '{}'::jsonb,
  capture_status text not null default 'partial'
    check (capture_status in ('success', 'partial', 'failed')),
  capture_error text,
  source_url text not null,
  observed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (snapshot_date, external_work_key)
);

create index if not exists myfans_public_work_daily_creator_date_idx
  on public.myfans_public_work_daily_snapshots (creator_id, snapshot_date desc);

create index if not exists myfans_public_work_daily_date_idx
  on public.myfans_public_work_daily_snapshots (snapshot_date desc);

create table if not exists public.myfans_public_work_daily_capture_runs (
  id bigint generated always as identity primary key,
  snapshot_date date not null,
  creator_id bigint not null references public.myfans_creators(id) on delete cascade,
  status text not null check (status in ('success', 'partial', 'failed')),
  attempts smallint not null default 1 check (attempts between 1 and 2),
  discovered_works integer not null default 0 check (discovered_works >= 0),
  recorded_works integer not null default 0 check (recorded_works >= 0),
  error_message text,
  source_url text not null,
  observed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (snapshot_date, creator_id)
);

create index if not exists myfans_public_work_capture_runs_date_idx
  on public.myfans_public_work_daily_capture_runs (snapshot_date desc, status);

alter table public.myfans_public_work_daily_snapshots enable row level security;
alter table public.myfans_public_work_daily_capture_runs enable row level security;
revoke all on table public.myfans_public_work_daily_snapshots from anon, authenticated;
revoke all on table public.myfans_public_work_daily_capture_runs from anon, authenticated;
revoke all on sequence public.myfans_public_work_daily_snapshots_id_seq from anon, authenticated;
revoke all on sequence public.myfans_public_work_daily_capture_runs_id_seq from anon, authenticated;
