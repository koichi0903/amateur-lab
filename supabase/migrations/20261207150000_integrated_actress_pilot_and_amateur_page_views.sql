-- Explicitly link five previously confirmed amateur performer records to standard actress profiles
-- and add a separate page-view event table for amateur work pages.
alter table public.fanza_amateur_performer_matches
  add column if not exists standard_actress_name text;

update public.fanza_amateur_performer_matches as m
set standard_actress_name = m.performer_name
where m.verification_status = 'confirmed'
  and m.performer_name in ('天馬ゆい', '皆月ひかる', '波多野結衣', '逢沢みゆ', '美園和花')
  and exists (
    select 1 from public.actress_profiles as p
    where p.name = m.performer_name
  );

create index if not exists fanza_amateur_performer_matches_standard_actress_idx
  on public.fanza_amateur_performer_matches (standard_actress_name, content_id)
  where verification_status = 'confirmed' and standard_actress_name is not null;

create table if not exists public.fanza_amateur_work_page_views (
  id bigint generated always as identity primary key,
  content_id text not null references public.fanza_amateur_works(content_id) on delete cascade,
  source_page text not null check (source_page in (
    'direct', 'home', 'ranking', 'new', 'sale', 'deals', 'price-report',
    'discovery', 'features', 'comparison', 'search', 'favorites', 'actress',
    'genre', 'maker', 'series', 'related', 'x', 'feed'
  )),
  price integer,
  discount_rate integer,
  discovery_score numeric,
  ranking integer,
  x_post_key text,
  external_channel text,
  external_source text,
  landing_path text,
  viewed_at timestamptz not null default now()
);

create index if not exists fanza_amateur_work_page_views_viewed_at_idx
  on public.fanza_amateur_work_page_views (viewed_at desc);
create index if not exists fanza_amateur_work_page_views_content_viewed_at_idx
  on public.fanza_amateur_work_page_views (content_id, viewed_at desc);

alter table public.fanza_amateur_work_page_views enable row level security;
revoke all on table public.fanza_amateur_work_page_views from anon, authenticated;
revoke all on sequence public.fanza_amateur_work_page_views_id_seq from public, anon, authenticated;
grant insert, select on table public.fanza_amateur_work_page_views to service_role;
grant usage, select on sequence public.fanza_amateur_work_page_views_id_seq to service_role;

create or replace function public.get_integrated_actress_summary(p_actress_name text)
returns table (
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
  amateur_history_first_at timestamptz,
  amateur_history_last_at timestamptz
)
language sql
stable
set search_path = public, pg_temp
as $$
  with regular_works as (
    select distinct
      w.id, w.product_id, w.is_on_sale, w.is_lowest_price, w.discount_rate
    from public.works as w
    where w.stage is distinct from 'DISCONTINUED'
      and exists (
        select 1
        from regexp_split_to_table(coalesce(w.actress, ''), '[,、/|・]+') as names(name)
        where btrim(names.name) = btrim(p_actress_name)
      )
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
    select 1 from public.fanza_amateur_performer_matches as m
    where m.standard_actress_name = btrim(p_actress_name)
      and m.verification_status = 'confirmed'
  );
$$;

revoke all on function public.get_integrated_actress_summary(text) from public, anon, authenticated;
grant execute on function public.get_integrated_actress_summary(text) to service_role;
