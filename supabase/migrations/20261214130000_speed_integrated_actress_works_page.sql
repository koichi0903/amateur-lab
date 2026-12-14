-- Speed up get_integrated_actress_works_page: page the union by ids first,
-- materialize jsonb payloads only for the returned page, count separately.
create or replace function public.get_integrated_actress_works_page(
  p_actress_name text,
  p_offset integer default 0,
  p_limit integer default 60
)
returns table (
  source_type text,
  regular_work jsonb,
  amateur_item jsonb,
  amateur_fetched_at timestamptz,
  amateur_image_url jsonb,
  amateur_sample_image_url jsonb,
  total_count bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with regular_ids as (
    select
      w.id,
      coalesce(w.release_date, w.product_release_date) as release_at
    from private.catalog_entity_works as entity
    join public.works as w on w.id = entity.work_id
    where entity.kind = 'actress'
      and entity.name = btrim(p_actress_name)
      and w.stage is distinct from 'DISCONTINUED'
  ),
  amateur_ids as (
    select distinct m.content_id
    from public.fanza_amateur_performer_matches as m
    where m.verification_status = 'confirmed'
      and m.standard_actress_name = btrim(p_actress_name)
  ),
  amateur_meta as (
    select
      w.content_id,
      case
        when left(coalesce(w.raw_item->>'date', ''), 10) ~ '^\d{4}-\d{2}-\d{2}$' then left(w.raw_item->>'date', 10)::date
        else null::date
      end as release_at
    from amateur_ids as ai
    join public.fanza_amateur_works as w on w.content_id = ai.content_id
    where w.is_listed = true
  ),
  counts as (
    select (select count(*) from regular_ids) + (select count(*) from amateur_meta) as total
  ),
  unioned as (
    select 'regular'::text as source_type, release_at, id as regular_id, null::text as amateur_id
    from regular_ids
    union all
    select 'amateur'::text, release_at, null::bigint, content_id
    from amateur_meta
  ),
  page as (
    select source_type, release_at, regular_id, amateur_id
    from unioned
    order by
      release_at desc nulls last,
      regular_id desc nulls last,
      amateur_id collate "C" asc nulls last
    offset greatest(coalesce(p_offset, 0), 0)
    limit least(greatest(coalesce(p_limit, 60), 1), 120)
  )
  select
    p.source_type,
    case when p.regular_id is not null
      then (select to_jsonb(w) from public.works as w where w.id = p.regular_id)
      else null::jsonb end,
    case when p.amateur_id is not null
      then (select w.raw_item from public.fanza_amateur_works as w where w.content_id = p.amateur_id)
      else null::jsonb end,
    case when p.amateur_id is not null
      then (select w.fetched_at from public.fanza_amateur_works as w where w.content_id = p.amateur_id)
      else null::timestamptz end,
    case when p.amateur_id is not null
      then (select w.image_url from public.fanza_amateur_works as w where w.content_id = p.amateur_id)
      else null::jsonb end,
    case when p.amateur_id is not null
      then (select w.sample_image_url from public.fanza_amateur_works as w where w.content_id = p.amateur_id)
      else null::jsonb end,
    (select total from counts)
  from page as p
  order by
    p.release_at desc nulls last,
    p.regular_id desc nulls last,
    p.amateur_id collate "C" asc nulls last;
$$;

revoke all on function public.get_integrated_actress_works_page(text, integer, integer) from public, anon, authenticated;
grant execute on function public.get_integrated_actress_works_page(text, integer, integer) to service_role;
