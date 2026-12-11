create table if not exists public.fanza_amateur_limited_time_sales (
  campaign_id integer not null,
  content_id text not null,
  sale_price integer not null check (sale_price > 0),
  regular_price integer check (regular_price is null or regular_price > 0),
  source_url text not null,
  last_seen_at timestamptz not null default now(),
  primary key (campaign_id, content_id)
);

create index if not exists fanza_amateur_limited_time_sales_recent_idx
  on public.fanza_amateur_limited_time_sales (campaign_id, last_seen_at desc);

alter table public.fanza_amateur_limited_time_sales enable row level security;
revoke all on public.fanza_amateur_limited_time_sales from anon, authenticated;
grant all on public.fanza_amateur_limited_time_sales to service_role;
