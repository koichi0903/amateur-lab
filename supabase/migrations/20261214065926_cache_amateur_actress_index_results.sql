-- Maintain per-actress counts and representative images as source rows change.
-- The first backfill is queued in small batches; reads keep using the legacy
-- RPC until the cache has been fully populated.
create schema if not exists private;
grant usage on schema private to service_role;

create table if not exists private.fanza_amateur_actress_index_cache (
  name text primary key,
  work_count bigint not null,
  image_url text,
  refreshed_at timestamptz not null
);

create table if not exists private.fanza_amateur_actress_index_refresh_queue (
  name text primary key,
  queued_at timestamptz not null default now()
);

create index if not exists fanza_amateur_actress_refresh_queue_order_idx
  on private.fanza_amateur_actress_index_refresh_queue (queued_at, name);

create table if not exists private.fanza_amateur_actress_index_cache_state (
  singleton boolean primary key default true check (singleton),
  is_ready boolean not null default false,
  refreshed_at timestamptz,
  updated_at timestamptz not null default now()
);

insert into private.fanza_amateur_actress_index_cache_state(singleton, is_ready)
values (true, false)
on conflict (singleton) do nothing;

create index if not exists fanza_amateur_performer_matches_confirmed_name_work_idx
  on public.fanza_amateur_performer_matches (performer_name, content_id)
  where verification_status = 'confirmed';

create index if not exists fanza_amateur_performer_matches_confirmed_work_name_idx
  on public.fanza_amateur_performer_matches (content_id, performer_name)
  where verification_status = 'confirmed';

create or replace function private.enqueue_fanza_amateur_actress_index_name(p_name text)
returns void
language sql
security definer
set search_path = ''
as $function$
  insert into private.fanza_amateur_actress_index_refresh_queue as existing_queue(name, queued_at)
  select case p_name when '静河' then '月瀬りりあ' else p_name end, now()
  where nullif(btrim(p_name), '') is not null
  on conflict (name) do update
    set queued_at = least(existing_queue.queued_at, excluded.queued_at);
$function$;

create or replace function private.queue_fanza_amateur_actress_index_match_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if tg_op <> 'INSERT' then
    perform private.enqueue_fanza_amateur_actress_index_name(old.performer_name);
  end if;
  if tg_op <> 'DELETE' then
    perform private.enqueue_fanza_amateur_actress_index_name(new.performer_name);
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$function$;

create or replace function private.queue_fanza_amateur_actress_index_work_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_content_id text;
  v_name text;
begin
  if tg_op <> 'INSERT' then v_content_id := old.content_id; end if;
  if tg_op <> 'DELETE' then v_content_id := new.content_id; end if;
  if tg_op = 'UPDATE' and old.content_id is distinct from new.content_id then
    for v_name in
      select distinct performer_name
      from public.fanza_amateur_performer_matches
      where content_id = old.content_id and verification_status = 'confirmed'
    loop
      perform private.enqueue_fanza_amateur_actress_index_name(v_name);
    end loop;
  end if;
  if v_content_id is not null then
    for v_name in
      select distinct performer_name
      from public.fanza_amateur_performer_matches
      where content_id = v_content_id and verification_status = 'confirmed'
    loop
      perform private.enqueue_fanza_amateur_actress_index_name(v_name);
    end loop;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$function$;

drop trigger if exists queue_fanza_actress_match_insert on public.fanza_amateur_performer_matches;
create trigger queue_fanza_actress_match_insert
after insert on public.fanza_amateur_performer_matches
for each row execute function private.queue_fanza_amateur_actress_index_match_change();

drop trigger if exists queue_fanza_actress_match_update on public.fanza_amateur_performer_matches;
create trigger queue_fanza_actress_match_update
after update of performer_name, content_id, verification_status on public.fanza_amateur_performer_matches
for each row
when (old.performer_name is distinct from new.performer_name
   or old.content_id is distinct from new.content_id
   or old.verification_status is distinct from new.verification_status)
execute function private.queue_fanza_amateur_actress_index_match_change();

drop trigger if exists queue_fanza_actress_match_delete on public.fanza_amateur_performer_matches;
create trigger queue_fanza_actress_match_delete
after delete on public.fanza_amateur_performer_matches
for each row execute function private.queue_fanza_amateur_actress_index_match_change();

drop trigger if exists queue_fanza_actress_work_insert on public.fanza_amateur_works;
create trigger queue_fanza_actress_work_insert
after insert on public.fanza_amateur_works
for each row execute function private.queue_fanza_amateur_actress_index_work_change();

drop trigger if exists queue_fanza_actress_work_update on public.fanza_amateur_works;
create trigger queue_fanza_actress_work_update
after update of content_id, is_listed, api_date, image_url, raw_item on public.fanza_amateur_works
for each row
when (old.content_id is distinct from new.content_id
   or old.is_listed is distinct from new.is_listed
   or old.api_date is distinct from new.api_date
   or old.image_url is distinct from new.image_url
   or old.raw_item is distinct from new.raw_item)
execute function private.queue_fanza_amateur_actress_index_work_change();

drop trigger if exists queue_fanza_actress_work_delete on public.fanza_amateur_works;
create trigger queue_fanza_actress_work_delete
after delete on public.fanza_amateur_works
for each row execute function private.queue_fanza_amateur_actress_index_work_change();

-- One-time seed of the queue. Aggregation itself is limited to 50 actresses per
-- cron execution instead of rescanning every performer for every page request.
insert into private.fanza_amateur_actress_index_refresh_queue(name)
select distinct case m.performer_name when '静河' then '月瀬りりあ' else m.performer_name end
from public.fanza_amateur_performer_matches as m
where m.verification_status = 'confirmed'
  and nullif(btrim(m.performer_name), '') is not null
on conflict (name) do nothing;

create or replace function private.refresh_fanza_amateur_actress_index_batch(p_batch_size integer default 50)
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_processed integer := 0;
begin
  with batch as materialized (
    select q.name
    from private.fanza_amateur_actress_index_refresh_queue as q
    order by q.queued_at, q.name
    limit least(greatest(coalesce(p_batch_size, 50), 1), 100)
    for update skip locked
  ), performer_works as materialized (
    select distinct
      b.name,
      m.content_id,
      w.api_date,
      coalesce(
        nullif(w.image_url ->> 'large', ''),
        nullif(w.image_url ->> 'small', ''),
        nullif(w.image_url ->> 'list', ''),
        nullif(w.raw_item #>> '{imageURL,large}', ''),
        nullif(w.raw_item #>> '{imageURL,small}', '')
      ) as image_url
    from batch as b
    join public.fanza_amateur_performer_matches as m
      on case m.performer_name when '静河' then '月瀬りりあ' else m.performer_name end = b.name
     and m.verification_status = 'confirmed'
    join public.fanza_amateur_works as w
      on w.content_id = m.content_id
     and w.is_listed = true
  ), stats as materialized (
    select name, count(*)::bigint as work_count
    from performer_works
    group by name
  ), top_images as materialized (
    select distinct on (name) name, image_url
    from performer_works
    where image_url is not null
    order by name, api_date desc nulls last, content_id
  ), upserted as (
    insert into private.fanza_amateur_actress_index_cache(name, work_count, image_url, refreshed_at)
    select stats.name, stats.work_count, top_images.image_url, now()
    from stats
    left join top_images using (name)
    on conflict (name) do update
      set work_count = excluded.work_count,
          image_url = excluded.image_url,
          refreshed_at = excluded.refreshed_at
    returning name
  ), removed as (
    delete from private.fanza_amateur_actress_index_cache as cache
    using batch
    where cache.name = batch.name
      and not exists (select 1 from stats where stats.name = batch.name)
    returning cache.name
  ), deleted_queue as (
    delete from private.fanza_amateur_actress_index_refresh_queue as queue
    using batch
    where queue.name = batch.name
    returning queue.name
  )
  select count(*)::integer into v_processed from batch;

  if not exists (select 1 from private.fanza_amateur_actress_index_refresh_queue) then
    update private.fanza_amateur_actress_index_cache_state
    set is_ready = true, refreshed_at = now(), updated_at = now()
    where singleton;
  end if;
  return v_processed;
end;
$function$;

create or replace function public.get_fanza_amateur_actress_index_cache_status()
returns table(is_ready boolean, pending_names bigint, refreshed_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $function$
  select state.is_ready,
    (select count(*) from private.fanza_amateur_actress_index_refresh_queue),
    state.refreshed_at
  from private.fanza_amateur_actress_index_cache_state as state
  where state.singleton;
$function$;

create or replace function public.get_fanza_amateur_actress_index_cached(
  p_query text default null,
  p_sort text default 'count-desc',
  p_offset integer default 0,
  p_limit integer default 24
)
returns table (
  name text, work_count bigint, image_url text, profile_image_url text, ruby text,
  birthday date, height_cm numeric, bust_cm numeric, waist_cm numeric,
  hip_cm numeric, cup text, total_count bigint
)
language sql
stable
security definer
set search_path = ''
as $function$
  with enriched as (
    select c.name, c.work_count, c.image_url,
      coalesce(nullif(p.image_url_large, ''), nullif(p.image_url_small, '')) as profile_image_url,
      p.ruby, p.birthday, p.height_cm, p.bust_cm, p.waist_cm, p.hip_cm, p.cup
    from private.fanza_amateur_actress_index_cache as c
    join private.fanza_amateur_actress_index_cache_state as state
      on state.singleton and state.is_ready
    left join lateral (
      select p.ruby, p.birthday, p.height_cm, p.bust_cm, p.waist_cm, p.hip_cm, p.cup,
        p.image_url_large, p.image_url_small
      from public.actress_profiles as p
      where p.name = c.name
      order by (p.image_url_large is not null) desc, p.updated_at desc nulls last, p.dmm_actress_id
      limit 1
    ) as p on true
  ), filtered as (
    select e.*
    from enriched as e
    where nullif(btrim(p_query), '') is null
       or e.name ilike '%' || btrim(p_query) || '%'
       or coalesce(e.ruby, '') ilike '%' || btrim(p_query) || '%'
       or (btrim(p_query) = '静河' and e.name = '月瀬りりあ')
  )
  select e.name, e.work_count, e.image_url, e.profile_image_url, e.ruby,
    e.birthday, e.height_cm, e.bust_cm, e.waist_cm, e.hip_cm, e.cup,
    count(*) over() as total_count
  from filtered as e
  order by
    case when nullif(btrim(p_query), '') is not null and
      (e.name = btrim(p_query) or (btrim(p_query) = '静河' and e.name = '月瀬りりあ')) then 0 else 1 end,
    case when p_sort = 'count-desc' then e.work_count end desc nulls last,
    case when p_sort = 'count-asc' then e.work_count end asc nulls last,
    case when p_sort = 'birthday-asc' then e.birthday end asc nulls last,
    case when p_sort = 'birthday-desc' then e.birthday end desc nulls last,
    case when p_sort = 'height-asc' then e.height_cm end asc nulls last,
    case when p_sort = 'height-desc' then e.height_cm end desc nulls last,
    case when p_sort = 'bust-asc' then e.bust_cm end asc nulls last,
    case when p_sort = 'bust-desc' then e.bust_cm end desc nulls last,
    case when p_sort = 'waist-asc' then e.waist_cm end asc nulls last,
    case when p_sort = 'waist-desc' then e.waist_cm end desc nulls last,
    case when p_sort = 'hip-asc' then e.hip_cm end asc nulls last,
    case when p_sort = 'hip-desc' then e.hip_cm end desc nulls last,
    case when p_sort = 'cup-asc' then ascii(upper(left(e.cup, 1))) end asc nulls last,
    case when p_sort = 'cup-desc' then ascii(upper(left(e.cup, 1))) end desc nulls last,
    e.name asc
  limit least(greatest(coalesce(p_limit, 24), 1), 48)
  offset greatest(coalesce(p_offset, 0), 0);
$function$;

revoke all on function private.enqueue_fanza_amateur_actress_index_name(text) from public, anon, authenticated;
revoke all on function private.queue_fanza_amateur_actress_index_match_change() from public, anon, authenticated;
revoke all on function private.queue_fanza_amateur_actress_index_work_change() from public, anon, authenticated;
revoke all on function private.refresh_fanza_amateur_actress_index_batch(integer) from public, anon, authenticated;
grant execute on function private.refresh_fanza_amateur_actress_index_batch(integer) to service_role;
revoke all on function public.get_fanza_amateur_actress_index_cache_status() from public, anon, authenticated;
revoke all on function public.get_fanza_amateur_actress_index_cached(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.get_fanza_amateur_actress_index_cache_status() to service_role;
grant execute on function public.get_fanza_amateur_actress_index_cached(text, text, integer, integer) to service_role;

do $schedule$
begin
  if not exists (select 1 from cron.job where jobname = 'refresh-fanza-amateur-actress-index-cache') then
    perform cron.schedule(
      'refresh-fanza-amateur-actress-index-cache',
      '* * * * *',
      'select private.refresh_fanza_amateur_actress_index_batch(50);'
    );
  end if;
end;
$schedule$;
