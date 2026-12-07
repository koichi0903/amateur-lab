-- Root-cause fixes for repeated SQLSTATE 57014 on public read paths.
-- 1) Cover summary price history reads used by the integrated actress RPC.
-- 2) Replace broad substring-and-sort related-work lookups with the existing
--    normalized, score-ordered entity index.

create index if not exists fanza_amateur_price_history_summary_cover_idx
  on public.fanza_amateur_price_history (content_id, price_type)
  include (price, observed_at)
  where price_type = 'summary';

create or replace function public.get_integrated_actress_summary(p_actress_name text)
returns table(
  regular_work_count bigint,
  amateur_work_count bigint,
  sale_work_count bigint,
  lowest_tie_or_update_count bigint,
  max_discount_rate integer,
  regular_history_work_count bigint,
  regular_history_row_count bigint,
  regular_history_first_at timestamp without time zone,
  regular_history_last_at timestamp without time zone,
  amateur_history_work_count bigint,
  amateur_history_row_count bigint,
  amateur_history_first_at timestamp with time zone,
  amateur_history_last_at timestamp with time zone
)
language sql
stable
set search_path to 'public', 'pg_temp'
as $function$
  with regular_works as (
    select
      w.id,
      w.product_id,
      w.is_on_sale,
      w.is_lowest_price,
      w.discount_rate
    from private.catalog_entity_works as entity
    join public.works as w on w.id = entity.work_id
    where entity.kind = 'actress'
      and entity.name = btrim(p_actress_name)
      and w.stage is distinct from 'DISCONTINUED'
  ),
  amateur_works as (
    select distinct
      aw.content_id,
      aw.prices,
      aw.campaign
    from public.fanza_amateur_performer_matches as m
    join public.fanza_amateur_works as aw
      on aw.content_id = m.content_id
     and aw.is_listed = true
    where m.verification_status = 'confirmed'
      and m.standard_actress_name = btrim(p_actress_name)
  ),
  amateur_history as (
    select
      ph.content_id,
      min(nullif(regexp_replace(coalesce(ph.price, ''), '[^0-9]', '', 'g'), '')::integer) as lowest_observed_price,
      count(*)::bigint as history_rows,
      min(ph.observed_at) as first_observed_at,
      max(ph.observed_at) as last_observed_at
    from public.fanza_amateur_price_history as ph
    join amateur_works as aw on aw.content_id = ph.content_id
    where ph.price_type = 'summary'
    group by ph.content_id
  ),
  regular_history as (
    select
      count(distinct ph.product_id)::bigint as history_work_count,
      count(*)::bigint as history_row_count,
      min(ph.changed_at) as first_observed_at,
      max(ph.changed_at) as last_observed_at
    from public.price_history as ph
    join regular_works as rw on rw.product_id = ph.product_id
  ),
  amateur_history_summary as (
    select
      count(*)::bigint as history_work_count,
      coalesce(sum(history_rows), 0)::bigint as history_row_count,
      min(first_observed_at) as first_observed_at,
      max(last_observed_at) as last_observed_at
    from amateur_history
  ),
  counts as (
    select
      (select count(*)::bigint from regular_works) as regular_work_count,
      (select count(*)::bigint from amateur_works) as amateur_work_count,
      (
        select count(*)::bigint from regular_works where coalesce(is_on_sale, false)
      ) +
      (
        select count(*)::bigint
        from amateur_works as aw
        where exists (
          select 1
          from jsonb_array_elements(
            case when jsonb_typeof(aw.campaign) = 'array' then aw.campaign else '[]'::jsonb end
          ) as campaign(value)
          where coalesce(
            case
              when nullif(campaign.value->>'date_begin', '') is null then true
              else (campaign.value->>'date_begin')::timestamp at time zone 'Asia/Tokyo' <= now()
            end,
            true
          )
          and coalesce(
            case
              when nullif(campaign.value->>'date_end', '') is null then true
              else (campaign.value->>'date_end')::timestamp at time zone 'Asia/Tokyo' >= now()
            end,
            true
          )
        )
      ) as sale_work_count,
      (
        select count(*)::bigint from regular_works where coalesce(is_lowest_price, false)
      ) +
      (
        select count(*)::bigint
        from amateur_works as aw
        join amateur_history as ah on ah.content_id = aw.content_id
        where nullif(regexp_replace(coalesce(aw.prices->>'price', ''), '[^0-9]', '', 'g'), '') is not null
          and regexp_replace(coalesce(aw.prices->>'price', ''), '[^0-9]', '', 'g')::integer <= ah.lowest_observed_price
      ) as lowest_tie_or_update_count,
      greatest(
        coalesce((select max(discount_rate) from regular_works), 0),
        coalesce((
          select max(
            case
              when nullif(regexp_replace(coalesce(aw.prices->>'list_price', ''), '[^0-9]', '', 'g'), '') is null
                or nullif(regexp_replace(coalesce(aw.prices->>'price', ''), '[^0-9]', '', 'g'), '') is null then null
              when regexp_replace(coalesce(aw.prices->>'list_price', ''), '[^0-9]', '', 'g')::integer <= 0 then null
              else round(
                100.0 * (
                  regexp_replace(coalesce(aw.prices->>'list_price', ''), '[^0-9]', '', 'g')::integer
                  - regexp_replace(coalesce(aw.prices->>'price', ''), '[^0-9]', '', 'g')::integer
                ) / regexp_replace(coalesce(aw.prices->>'list_price', ''), '[^0-9]', '', 'g')::integer
              )::integer
            end
          )
          from amateur_works as aw
        ), 0)
      )::integer as max_discount_rate
  )
  select
    counts.regular_work_count,
    counts.amateur_work_count,
    counts.sale_work_count,
    counts.lowest_tie_or_update_count,
    counts.max_discount_rate,
    regular_history.history_work_count,
    regular_history.history_row_count,
    regular_history.first_observed_at,
    regular_history.last_observed_at,
    amateur_history_summary.history_work_count,
    amateur_history_summary.history_row_count,
    amateur_history_summary.first_observed_at,
    amateur_history_summary.last_observed_at
  from counts
  cross join regular_history
  cross join amateur_history_summary
  where exists (
    select 1
    from public.fanza_amateur_performer_matches as m
    where m.standard_actress_name = btrim(p_actress_name)
      and m.verification_status = 'confirmed'
  );
$function$;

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
