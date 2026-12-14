create or replace function public.prune_fanza_amateur_api_catalog_items(
  p_batch_size integer default 2000,
  p_dry_run boolean default true
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
set statement_timeout = '120s'
as $$
declare
  v_latest_completed_run_id uuid;
  v_retained_run_ids uuid[] := array[]::uuid[];
  v_retained_runs jsonb := '[]'::jsonb;
  v_planned_run_count bigint := 0;
  v_planned_item_count bigint := 0;
  v_protected_run_count bigint := 0;
  v_deleted_count bigint := 0;
  v_remaining_item_count bigint := 0;
  v_has_more boolean := false;
begin
  if p_batch_size is null or p_batch_size < 1 or p_batch_size > 2000 then
    raise exception 'p_batch_size must be between 1 and 2000';
  end if;

  if p_dry_run is null then
    raise exception 'p_dry_run must not be null';
  end if;

  if not pg_catalog.pg_try_advisory_xact_lock(743122, 20261212) then
    raise exception 'another catalog item prune is already running';
  end if;

  select r.id
    into v_latest_completed_run_id
  from public.fanza_amateur_api_catalog_runs as r
  where r.status = 'completed'
    and r.completed_at is not null
  order by r.completed_at desc, r.started_at desc, r.id desc
  limit 1;

  with monthly_anchors as (
    select distinct on (pg_catalog.date_trunc('month', r.completed_at)) r.id
    from public.fanza_amateur_api_catalog_runs as r
    where r.status = 'completed'
      and r.completed_at is not null
      and r.completed_at >= pg_catalog.date_trunc('month', pg_catalog.statement_timestamp() - interval '11 months')
    order by pg_catalog.date_trunc('month', r.completed_at), r.completed_at desc, r.started_at desc, r.id desc
  ), retained as (
    select id from monthly_anchors
    union
    select v_latest_completed_run_id where v_latest_completed_run_id is not null
  )
  select
    coalesce(pg_catalog.array_agg(retained.id), array[]::uuid[]),
    coalesce(
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'run_id', retained.id,
          'item_count', item_counts.item_count,
          'expected_item_count', item_counts.expected_item_count
        ) order by runs.completed_at desc, retained.id
      ),
      '[]'::jsonb
    )
  into v_retained_run_ids, v_retained_runs
  from retained
  join public.fanza_amateur_api_catalog_runs as runs on runs.id = retained.id
  cross join lateral (
    select
      (select pg_catalog.count(*) from public.fanza_amateur_api_catalog_items as i where i.run_id = retained.id) as item_count,
      runs.expected_item_count
  ) as item_counts;

  if v_latest_completed_run_id is not null and not (v_latest_completed_run_id = any(v_retained_run_ids)) then
    raise exception 'latest completed catalog run % was not retained', v_latest_completed_run_id;
  end if;

  if exists (
    select 1
    from public.fanza_amateur_api_catalog_runs as r
    where r.id = any(v_retained_run_ids)
      and r.expected_item_count <> (
        select pg_catalog.count(*)
        from public.fanza_amateur_api_catalog_items as i
        where i.run_id = r.id
      )
  ) then
    raise exception 'a retained catalog run item count does not match expected_item_count';
  end if;

  select pg_catalog.count(*)
    into v_protected_run_count
  from public.fanza_amateur_api_catalog_runs as r
  where r.status <> 'completed' or r.completed_at is null;

  if p_dry_run then
    select pg_catalog.count(distinct r.id), pg_catalog.count(i.run_id)
      into v_planned_run_count, v_planned_item_count
    from public.fanza_amateur_api_catalog_runs as r
    join public.fanza_amateur_api_catalog_items as i on i.run_id = r.id
    where r.status = 'completed'
      and r.completed_at is not null
      and not (r.id = any(v_retained_run_ids));
  end if;

  if not p_dry_run then
    with candidates as (
      select i.ctid
      from public.fanza_amateur_api_catalog_items as i
      join public.fanza_amateur_api_catalog_runs as r on r.id = i.run_id
      where r.status = 'completed'
        and r.completed_at is not null
        and not (r.id = any(v_retained_run_ids))
        and r.id <> coalesce(v_latest_completed_run_id, '00000000-0000-0000-0000-000000000000'::uuid)
      order by i.fetched_at asc, i.run_id asc, i.source_offset asc, i.content_id asc
      limit p_batch_size
      for update of i skip locked
    )
    delete from public.fanza_amateur_api_catalog_items as i
    using candidates
    where i.ctid = candidates.ctid;
    get diagnostics v_deleted_count = row_count;

    select pg_catalog.count(*)
      into v_remaining_item_count
    from public.fanza_amateur_api_catalog_items as i
    join public.fanza_amateur_api_catalog_runs as r on r.id = i.run_id
    where r.status = 'completed'
      and r.completed_at is not null
      and not (r.id = any(v_retained_run_ids));

    v_has_more := v_remaining_item_count > 0;
  else
    v_remaining_item_count := v_planned_item_count;
    v_has_more := v_planned_item_count > 0;
  end if;

  return pg_catalog.jsonb_build_object(
    'dry_run', p_dry_run,
    'planned_run_count', v_planned_run_count,
    'planned_item_count', v_planned_item_count,
    'protected_run_count', v_protected_run_count,
    'retained_runs', v_retained_runs,
    'deleted_count', v_deleted_count,
    'remaining_item_count', v_remaining_item_count,
    'has_more', v_has_more,
    'latest_completed_run_id', v_latest_completed_run_id
  );
end;
$$;

revoke all on function public.prune_fanza_amateur_api_catalog_items(integer, boolean) from public, anon, authenticated;
grant execute on function public.prune_fanza_amateur_api_catalog_items(integer, boolean) to service_role;
grant delete on table public.fanza_amateur_api_catalog_items to service_role;

create or replace function public.prune_fanza_amateur_api_catalog_items_by_run(
  p_dry_run boolean default true
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
set statement_timeout = '120s'
as $$
declare
  v_latest_completed_run_id uuid;
  v_retained_run_ids uuid[] := array[]::uuid[];
  v_retained_runs jsonb := '[]'::jsonb;
  v_planned_run_count bigint := 0;
  v_planned_item_count bigint := 0;
  v_protected_run_count bigint := 0;
  v_processed_run_id uuid;
  v_deleted_count bigint := 0;
  v_has_more boolean := false;
begin
  if p_dry_run is null then
    raise exception 'p_dry_run must not be null';
  end if;

  if not pg_catalog.pg_try_advisory_xact_lock(743122, 20261212) then
    raise exception 'another catalog item prune is already running';
  end if;

  select r.id
    into v_latest_completed_run_id
  from public.fanza_amateur_api_catalog_runs as r
  where r.status = 'completed'
    and r.completed_at is not null
  order by r.completed_at desc, r.started_at desc, r.id desc
  limit 1;

  with monthly_anchors as (
    select distinct on (pg_catalog.date_trunc('month', r.completed_at)) r.id
    from public.fanza_amateur_api_catalog_runs as r
    where r.status = 'completed'
      and r.completed_at is not null
      and r.completed_at >= pg_catalog.date_trunc('month', pg_catalog.statement_timestamp() - interval '11 months')
    order by pg_catalog.date_trunc('month', r.completed_at), r.completed_at desc, r.started_at desc, r.id desc
  ), retained as (
    select id from monthly_anchors
    union
    select v_latest_completed_run_id where v_latest_completed_run_id is not null
  )
  select
    coalesce(pg_catalog.array_agg(retained.id), array[]::uuid[]),
    coalesce(
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'run_id', retained.id,
          'item_count', item_counts.item_count,
          'expected_item_count', item_counts.expected_item_count
        ) order by runs.completed_at desc, retained.id
      ),
      '[]'::jsonb
    )
  into v_retained_run_ids, v_retained_runs
  from retained
  join public.fanza_amateur_api_catalog_runs as runs on runs.id = retained.id
  cross join lateral (
    select
      (select pg_catalog.count(*) from public.fanza_amateur_api_catalog_items as i where i.run_id = retained.id) as item_count,
      runs.expected_item_count
  ) as item_counts;

  if v_latest_completed_run_id is not null and not (v_latest_completed_run_id = any(v_retained_run_ids)) then
    raise exception 'latest completed catalog run % was not retained', v_latest_completed_run_id;
  end if;

  if exists (
    select 1
    from public.fanza_amateur_api_catalog_runs as r
    where r.id = any(v_retained_run_ids)
      and r.expected_item_count <> (
        select pg_catalog.count(*)
        from public.fanza_amateur_api_catalog_items as i
        where i.run_id = r.id
      )
  ) then
    raise exception 'a retained catalog run item count does not match expected_item_count';
  end if;

  select pg_catalog.count(*)
    into v_protected_run_count
  from public.fanza_amateur_api_catalog_runs as r
  where r.status <> 'completed' or r.completed_at is null;

  select pg_catalog.count(distinct r.id), pg_catalog.count(i.run_id)
    into v_planned_run_count, v_planned_item_count
  from public.fanza_amateur_api_catalog_runs as r
  join public.fanza_amateur_api_catalog_items as i on i.run_id = r.id
  where r.status = 'completed'
    and r.completed_at is not null
    and not (r.id = any(v_retained_run_ids));

  select r.id
    into v_processed_run_id
  from public.fanza_amateur_api_catalog_runs as r
  where r.status = 'completed'
    and r.completed_at is not null
    and not (r.id = any(v_retained_run_ids))
    and r.id <> coalesce(v_latest_completed_run_id, '00000000-0000-0000-0000-000000000000'::uuid)
    and exists (
      select 1
      from public.fanza_amateur_api_catalog_items as i
      where i.run_id = r.id
    )
  order by r.completed_at asc, r.started_at asc, r.id asc
  limit 1;

  if not p_dry_run and v_processed_run_id is not null then
    delete from public.fanza_amateur_api_catalog_items as i
    where i.run_id = v_processed_run_id;
    get diagnostics v_deleted_count = row_count;
  end if;

  select exists (
    select 1
    from public.fanza_amateur_api_catalog_runs as r
    where r.status = 'completed'
      and r.completed_at is not null
      and not (r.id = any(v_retained_run_ids))
      and r.id <> coalesce(v_latest_completed_run_id, '00000000-0000-0000-0000-000000000000'::uuid)
      and exists (
        select 1
        from public.fanza_amateur_api_catalog_items as i
        where i.run_id = r.id
      )
  )
  into v_has_more;

  return pg_catalog.jsonb_build_object(
    'mode', 'run',
    'dry_run', p_dry_run,
    'planned_run_count', v_planned_run_count,
    'planned_item_count', v_planned_item_count,
    'protected_run_count', v_protected_run_count,
    'retained_runs', v_retained_runs,
    'processed_run_id', v_processed_run_id,
    'deleted_count', v_deleted_count,
    'has_more', v_has_more,
    'latest_completed_run_id', v_latest_completed_run_id
  );
end;
$$;

revoke all on function public.prune_fanza_amateur_api_catalog_items_by_run(boolean) from public, anon, authenticated;
grant execute on function public.prune_fanza_amateur_api_catalog_items_by_run(boolean) to service_role;


