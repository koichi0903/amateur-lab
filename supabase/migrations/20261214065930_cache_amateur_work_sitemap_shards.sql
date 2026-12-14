-- Publish all amateur-work sitemap shards from one committed snapshot. A failed
-- refresh leaves the prior generation available to public sitemap requests.
create schema if not exists private;
grant usage on schema private to service_role;

create table if not exists private.amateur_work_sitemap_cache (
  generation_id uuid not null,
  shard_number integer not null,
  ordinal integer not null,
  content_id text not null,
  last_modified timestamptz,
  primary key (generation_id, shard_number, ordinal),
  unique (generation_id, content_id)
);

create table if not exists private.amateur_work_sitemap_cache_state (
  singleton boolean primary key default true check (singleton),
  generation_id uuid not null,
  eligible_count bigint not null,
  refreshed_at timestamptz not null
);

create index if not exists amateur_work_sitemap_cache_shard_order_idx
  on private.amateur_work_sitemap_cache (generation_id, shard_number, ordinal);

create or replace function private.refresh_amateur_work_sitemap_cache()
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_generation_id uuid := gen_random_uuid();
  v_eligible_count bigint;
begin
  with eligible as materialized (
    select w.content_id, w.fetched_at as last_modified
    from public.fanza_amateur_works as w
    cross join lateral (
      select
        nullif(replace((regexp_match(coalesce(w.prices ->> 'price', ''), '[0-9][0-9,]*'))[1], ',', ''), '')::numeric as price_value,
        nullif(replace((regexp_match(coalesce(w.prices ->> 'list_price', ''), '[0-9][0-9,]*'))[1], ',', ''), '')::numeric as list_price_value
    ) as raw_price
    cross join lateral (
      select case
        when raw_price.price_value between 1 and 9007199254740991 then raw_price.price_value
        when raw_price.list_price_value between 1 and 9007199254740991 then raw_price.list_price_value
      end as price
    ) as parsed
    where w.is_listed = true
      and w.missing_since is null
      and btrim(w.content_id) <> ''
      and coalesce(
        nullif(btrim(w.image_url ->> 'large'), ''),
        nullif(btrim(w.image_url ->> 'small'), ''),
        nullif(btrim(w.image_url ->> 'list'), '')
      ) is not null
      and nullif(btrim(coalesce(w.affiliate_url, '')), '') is not null
      and parsed.price >= 1
  ), numbered as (
    select
      content_id,
      last_modified,
      row_number() over (order by content_id) as row_number
    from eligible
  )
  insert into private.amateur_work_sitemap_cache (
    generation_id, shard_number, ordinal, content_id, last_modified
  )
  select
    v_generation_id,
    ((row_number - 1) / 1000 + 1)::integer,
    ((row_number - 1) % 1000 + 1)::integer,
    content_id,
    last_modified
  from numbered;

  get diagnostics v_eligible_count = row_count;

  insert into private.amateur_work_sitemap_cache_state(singleton, generation_id, eligible_count, refreshed_at)
  values (true, v_generation_id, v_eligible_count, now())
  on conflict (singleton) do update
    set generation_id = excluded.generation_id,
        eligible_count = excluded.eligible_count,
        refreshed_at = excluded.refreshed_at;

  delete from private.amateur_work_sitemap_cache
  where generation_id <> v_generation_id;
end;
$function$;

create or replace function public.get_amateur_work_sitemap_shard_count()
returns integer
language sql
stable
security definer
set search_path = ''
as $function$
  select coalesce(ceil(eligible_count / 1000.0)::integer, 0)
  from private.amateur_work_sitemap_cache_state
  where singleton;
$function$;

create or replace function public.get_amateur_work_sitemap_shard(p_shard_number integer)
returns table(content_id text, last_modified timestamptz)
language sql
stable
security definer
set search_path = ''
as $function$
  select cache.content_id, cache.last_modified
  from private.amateur_work_sitemap_cache_state as state
  join private.amateur_work_sitemap_cache as cache
    on cache.generation_id = state.generation_id
   and cache.shard_number = p_shard_number
  where state.singleton
  order by cache.ordinal;
$function$;

revoke all on function private.refresh_amateur_work_sitemap_cache() from public, anon, authenticated;
grant execute on function private.refresh_amateur_work_sitemap_cache() to service_role;
revoke all on function public.get_amateur_work_sitemap_shard_count() from public, anon, authenticated;
revoke all on function public.get_amateur_work_sitemap_shard(integer) from public, anon, authenticated;
grant execute on function public.get_amateur_work_sitemap_shard_count() to service_role;
grant execute on function public.get_amateur_work_sitemap_shard(integer) to service_role;

do $schedule$
begin
  if not exists (select 1 from cron.job where jobname = 'refresh-amateur-work-sitemap-cache') then
    perform cron.schedule(
      'refresh-amateur-work-sitemap-cache',
      '17 */6 * * *',
      'select private.refresh_amateur_work_sitemap_cache();'
    );
  end if;
end;
$schedule$;

-- Seed once at migration time; future public requests read the stable snapshot.
select private.refresh_amateur_work_sitemap_cache();
