-- Root-cause fixes for repeated SQLSTATE 57014 on public read paths.
-- The integrated-actress function keeps its matching semantics; this covering
-- index removes repeated heap reads for its confirmed summary-history rows.
-- Related-work inputs are normalized entity values, so use the existing exact,
-- score-ordered entity mapping instead of broad substring scans and full sorts.

create index if not exists fanza_amateur_price_history_summary_cover_idx
  on public.fanza_amateur_price_history (content_id, price_type)
  include (price, observed_at)
  where price_type = 'summary';

create or replace function public.get_work_related_candidates(
  p_work_id bigint,
  p_actress text,
  p_series text,
  p_genre text,
  p_maker text
)
returns table(work jsonb, weight integer, source_order integer, candidate_order bigint)
language sql
stable
set search_path to 'public'
as $function$
  with candidate_works as (
    (
      select matched.work, matched.weight, 1::integer as source_order, matched.candidate_order
      from (
        select w as work, 45::integer as weight,
          row_number() over (order by entity.score desc nulls last, entity.work_id) as candidate_order
        from private.catalog_entity_works as entity
        join public.works as w on w.id = entity.work_id
        where entity.kind = 'series'
          and entity.name = btrim(p_series)
          and p_series is not null
          and p_series <> ''
          and w.id <> p_work_id
        order by entity.score desc nulls last, entity.work_id
        limit 18
      ) as matched
    )
    union all
    (
      select matched.work, matched.weight, 2::integer as source_order, matched.candidate_order
      from (
        select w as work, 40::integer as weight,
          row_number() over (order by entity.score desc nulls last, entity.work_id) as candidate_order
        from private.catalog_entity_works as entity
        join public.works as w on w.id = entity.work_id
        where entity.kind = 'actress'
          and entity.name = btrim(p_actress)
          and p_actress is not null
          and p_actress <> ''
          and w.id <> p_work_id
        order by entity.score desc nulls last, entity.work_id
        limit 18
      ) as matched
    )
    union all
    (
      select matched.work, matched.weight, 3::integer as source_order, matched.candidate_order
      from (
        select w as work, 25::integer as weight,
          row_number() over (order by entity.score desc nulls last, entity.work_id) as candidate_order
        from private.catalog_entity_works as entity
        join public.works as w on w.id = entity.work_id
        where entity.kind = 'genre'
          and entity.name = btrim(p_genre)
          and p_genre is not null
          and p_genre <> ''
          and w.id <> p_work_id
        order by entity.score desc nulls last, entity.work_id
        limit 18
      ) as matched
    )
    union all
    (
      select matched.work, matched.weight, 4::integer as source_order, matched.candidate_order
      from (
        select w as work, 15::integer as weight,
          row_number() over (order by entity.score desc nulls last, entity.work_id) as candidate_order
        from private.catalog_entity_works as entity
        join public.works as w on w.id = entity.work_id
        where entity.kind = 'maker'
          and entity.name = btrim(p_maker)
          and p_maker is not null
          and p_maker <> ''
          and w.id <> p_work_id
        order by entity.score desc nulls last, entity.work_id
        limit 18
      ) as matched
    )
  )
  select
    jsonb_build_object(
      'id', (candidate.work).id,
      'product_id', (candidate.work).product_id,
      'title', (candidate.work).title,
      'actress', (candidate.work).actress,
      'genre', (candidate.work).genre,
      'maker', (candidate.work).maker,
      'series', (candidate.work).series,
      'image_url', (candidate.work).image_url,
      'score', (candidate.work).score,
      'review_average', (candidate.work).review_average,
      'review_count', (candidate.work).review_count,
      'price', (candidate.work).price,
      'sale_price', (candidate.work).sale_price,
      'list_price', (candidate.work).list_price,
      'discount_rate', (candidate.work).discount_rate,
      'sale_end_at', (candidate.work).sale_end_at,
      'affiliate_url', (candidate.work).affiliate_url,
      'stage', (candidate.work).stage
    ),
    candidate.weight,
    candidate.source_order,
    candidate.candidate_order
  from candidate_works as candidate
  order by candidate.source_order, candidate.candidate_order;
$function$;
