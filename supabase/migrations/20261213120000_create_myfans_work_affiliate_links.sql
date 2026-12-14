create table if not exists public.myfans_work_affiliate_links (
  post_id text primary key check (length(btrim(post_id)) > 0),
  creator_id bigint not null references public.myfans_creators(id) on delete cascade,
  affiliate_url text not null check (length(btrim(affiliate_url)) > 0),
  issued_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists myfans_work_affiliate_links_creator_idx
  on public.myfans_work_affiliate_links (creator_id, post_id);

alter table public.myfans_work_affiliate_links enable row level security;
revoke all privileges on table public.myfans_work_affiliate_links from public, anon, authenticated, service_role;
grant select, insert, update on table public.myfans_work_affiliate_links to service_role;

create policy "service role manages myfans work affiliate links"
  on public.myfans_work_affiliate_links
  for all
  to service_role
  using (true)
  with check (true);
