create or replace function public.get_catalog_entity_lastmod()
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  with work_entities as (
    select 'actress'::text as kind, btrim(entity_name) as name,
           greatest(w.created_at, w.updated_at) as modified
    from public.works w
    cross join lateral regexp_split_to_table(coalesce(w.actress, ''), '\s+/\s+') as entity_name
    union all
    select 'genre', btrim(entity_name), greatest(w.created_at, w.updated_at)
    from public.works w
    cross join lateral regexp_split_to_table(coalesce(w.genre, ''), '\s+/\s+') as entity_name
    union all
    select 'maker', btrim(entity_name), greatest(w.created_at, w.updated_at)
    from public.works w
    cross join lateral regexp_split_to_table(coalesce(w.maker, ''), '\s+/\s+') as entity_name
    union all
    select 'series', btrim(entity_name), greatest(w.created_at, w.updated_at)
    from public.works w
    cross join lateral regexp_split_to_table(coalesce(w.series, ''), '\s+/\s+') as entity_name
  ),
  work_lastmod as (
    select kind, name, max(modified) as modified
    from work_entities
    where name <> '' and modified is not null
    group by kind, name
  ),
  listed_works as (
    select aw.content_id, aw.fetched_at, aw.iteminfo
    from public.fanza_amateur_works aw
    where aw.is_listed = true and aw.missing_since is null
  ),
  performer_lastmod as (
    select m.standard_actress_name as name, max(lw.fetched_at) as modified
    from public.fanza_amateur_performer_matches m
    join listed_works lw on lw.content_id = m.content_id
    where m.verification_status = 'confirmed'
      and m.standard_actress_name is not null
      and lw.fetched_at is not null
    group by m.standard_actress_name
  ),
  profile_lastmod as (
    select ap.name, max(ap.updated_at) as modified
    from public.actress_profiles ap
    where ap.name is not null and ap.updated_at is not null
    group by ap.name
  ),
  actress_lastmod as (
    select name, max(modified) as modified
    from (
      select name, modified from work_lastmod where kind = 'actress'
      union all
      select name, modified from performer_lastmod
      union all
      select name, modified from profile_lastmod
    ) sources
    where name <> '' and modified is not null
    group by name
  ),
  amateur_entities as (
    select 'amateurGenre'::text as kind, element.value ->> 'name' as name, lw.fetched_at as modified
    from listed_works lw
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(lw.iteminfo -> 'genre') = 'array' then lw.iteminfo -> 'genre' else '[]'::jsonb end
    ) as element(value)
    union all
    select 'amateurMaker', element.value ->> 'name', lw.fetched_at
    from listed_works lw
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(lw.iteminfo -> 'maker') = 'array' then lw.iteminfo -> 'maker' else '[]'::jsonb end
    ) as element(value)
  ),
  amateur_lastmod as (
    select kind, name, max(modified) as modified
    from amateur_entities
    where name is not null and name <> '' and modified is not null
    group by kind, name
  )
  select jsonb_build_object(
    'actress', coalesce((select jsonb_object_agg(name, to_jsonb(modified)) from actress_lastmod), '{}'::jsonb),
    'genre', coalesce((select jsonb_object_agg(name, to_jsonb(modified)) from work_lastmod where kind = 'genre'), '{}'::jsonb),
    'maker', coalesce((select jsonb_object_agg(name, to_jsonb(modified)) from work_lastmod where kind = 'maker'), '{}'::jsonb),
    'series', coalesce((select jsonb_object_agg(name, to_jsonb(modified)) from work_lastmod where kind = 'series'), '{}'::jsonb),
    'amateurGenre', coalesce((select jsonb_object_agg(name, to_jsonb(modified)) from amateur_lastmod where kind = 'amateurGenre'), '{}'::jsonb),
    'amateurMaker', coalesce((select jsonb_object_agg(name, to_jsonb(modified)) from amateur_lastmod where kind = 'amateurMaker'), '{}'::jsonb)
  );
$$;

revoke all on function public.get_catalog_entity_lastmod() from public;
grant execute on function public.get_catalog_entity_lastmod() to service_role;
