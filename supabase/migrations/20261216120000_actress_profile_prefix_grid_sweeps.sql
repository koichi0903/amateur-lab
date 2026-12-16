create table if not exists public.actress_profile_sweep_runs (
  id uuid primary key default gen_random_uuid(),
  sweep_key text not null,
  status text not null check (status in ('running', 'failed', 'completed')),
  design_total_count integer not null,
  baseline_count integer,
  end_count integer,
  deduped_union_count integer,
  residual_count integer,
  signed_delta integer,
  unaccounted_count integer,
  excess_count integer,
  coverage_limited boolean,
  api_error text,
  started_at timestamptz not null default now(),
  last_api_request_at timestamptz,
  finished_at timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists actress_profile_sweep_runs_status_started_idx
  on public.actress_profile_sweep_runs (status, started_at desc);

create table if not exists public.actress_profile_sweep_cells (
  run_id uuid not null references public.actress_profile_sweep_runs(id) on delete cascade,
  cell_key text not null,
  initial_value text not null,
  cell_order integer not null,
  expected_count integer not null check (expected_count between 1 and 4900),
  observed_count integer,
  next_offset integer,
  done boolean not null default false,
  fetched_count integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (run_id, cell_key),
  unique (run_id, cell_order)
);

create index if not exists actress_profile_sweep_cells_pending_idx
  on public.actress_profile_sweep_cells (run_id, cell_order)
  where done = false;

create table if not exists public.actress_profile_sweep_ids (
  run_id uuid not null references public.actress_profile_sweep_runs(id) on delete cascade,
  actress_id text not null,
  cell_key text not null,
  page_offset integer not null,
  created_at timestamptz not null default now(),
  primary key (run_id, actress_id)
);

create index if not exists actress_profile_sweep_ids_run_idx
  on public.actress_profile_sweep_ids (run_id);

alter table public.actress_profile_sweep_runs enable row level security;
alter table public.actress_profile_sweep_cells enable row level security;
alter table public.actress_profile_sweep_ids enable row level security;

revoke all on table public.actress_profile_sweep_runs from anon, authenticated;
revoke all on table public.actress_profile_sweep_cells from anon, authenticated;
revoke all on table public.actress_profile_sweep_ids from anon, authenticated;

comment on table public.actress_profile_sweep_runs is
  'Persistent run-level baseline, reconciliation, and error state for ActressSearch prefix-grid profile sweeps.';
comment on table public.actress_profile_sweep_cells is
  'Per-run ActressSearch grid cell resume cursor and paging outcome.';
comment on table public.actress_profile_sweep_ids is
  'Unique actress IDs observed by a prefix-grid sweep, deduplicated across cells and pages.';
