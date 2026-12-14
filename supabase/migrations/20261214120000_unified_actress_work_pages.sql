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
  with regular_works as (
    select
      w.id,
      coalesce(w.release_date, w.product_release_date) as release_at,
      to_jsonb(w) as regular_work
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
  amateur_works as (
    select
      w.content_id,
      case
        when left(coalesce(w.raw_item->>'date', ''), 10) ~ '^\d{4}-\d{2}-\d{2}$' then left(w.raw_item->>'date', 10)::date
        else null::date
      end as release_at,
      w.raw_item as amateur_item,
      w.fetched_at as amateur_fetched_at,
      w.image_url as amateur_image_url,
      w.sample_image_url as amateur_sample_image_url
    from amateur_ids as ai
    join public.fanza_amateur_works as w on w.content_id = ai.content_id
    where w.is_listed = true
  ),
  all_works as (
    select
      'regular'::text as source_type,
      rw.release_at,
      rw.id as regular_id,
      null::text as amateur_id,
      rw.regular_work,
      null::jsonb as amateur_item,
      null::timestamptz as amateur_fetched_at,
      null::jsonb as amateur_image_url,
      null::jsonb as amateur_sample_image_url
    from regular_works as rw
    union all
    select
      'amateur'::text,
      aw.release_at,
      null::bigint,
      aw.content_id,
      null::jsonb,
      aw.amateur_item,
      aw.amateur_fetched_at,
      aw.amateur_image_url,
      aw.amateur_sample_image_url
    from amateur_works as aw
  ),
  counted as (
    select *, count(*) over () as total_count
    from all_works
  )
  select
    counted.source_type,
    counted.regular_work,
    counted.amateur_item,
    counted.amateur_fetched_at,
    counted.amateur_image_url,
    counted.amateur_sample_image_url,
    counted.total_count
  from counted
  order by
    counted.release_at desc nulls last,
    counted.regular_id desc nulls last,
    counted.amateur_id collate "C" asc nulls last
  offset greatest(coalesce(p_offset, 0), 0)
  limit least(greatest(coalesce(p_limit, 60), 1), 120);
$$;

revoke all on function public.get_integrated_actress_works_page(text, integer, integer) from public, anon, authenticated;
grant execute on function public.get_integrated_actress_works_page(text, integer, integer) to service_role;
