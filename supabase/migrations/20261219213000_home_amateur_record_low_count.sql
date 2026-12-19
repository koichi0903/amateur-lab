create table if not exists public.fanza_amateur_price_minimums (
  content_id text primary key,
  lowest_price bigint not null check (lowest_price > 0)
);

create index if not exists fanza_amateur_price_history_daily_summary_idx
  on public.fanza_amateur_price_history (observed_date_jst)
  where price_type = 'summary';

alter table public.fanza_amateur_price_minimums enable row level security;
revoke all on table public.fanza_amateur_price_minimums from public, anon, authenticated;
grant select, insert, update, delete on table public.fanza_amateur_price_minimums to service_role;

insert into public.fanza_amateur_price_minimums (content_id, lowest_price)
select content_id, min(nullif(regexp_replace(coalesce(price, ''), '[^0-9]', '', 'g'), '')::bigint)
from public.fanza_amateur_price_history
where price_type = 'summary'
  and nullif(regexp_replace(coalesce(price, ''), '[^0-9]', '', 'g'), '') is not null
group by content_id
having min(nullif(regexp_replace(coalesce(price, ''), '[^0-9]', '', 'g'), '')::bigint) > 0
on conflict (content_id) do update set lowest_price = excluded.lowest_price;

create or replace function public.refresh_fanza_amateur_price_minimums_after_insert()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  insert into public.fanza_amateur_price_minimums (content_id, lowest_price)
  select content_id, min(nullif(regexp_replace(coalesce(price, ''), '[^0-9]', '', 'g'), '')::bigint)
  from new_rows
  where price_type = 'summary'
    and nullif(regexp_replace(coalesce(price, ''), '[^0-9]', '', 'g'), '') is not null
  group by content_id
  having min(nullif(regexp_replace(coalesce(price, ''), '[^0-9]', '', 'g'), '')::bigint) > 0
  on conflict (content_id) do update
    set lowest_price = least(public.fanza_amateur_price_minimums.lowest_price, excluded.lowest_price);
  return null;
end;
$$;

create or replace function public.refresh_fanza_amateur_price_minimums_after_mutation()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  if tg_op = 'UPDATE' then
    insert into public.fanza_amateur_price_minimums (content_id, lowest_price)
    select history.content_id, min(nullif(regexp_replace(coalesce(history.price, ''), '[^0-9]', '', 'g'), '')::bigint)
    from public.fanza_amateur_price_history history
    join (select content_id from old_rows union select content_id from new_rows) changed using (content_id)
    where history.price_type = 'summary'
      and nullif(regexp_replace(coalesce(history.price, ''), '[^0-9]', '', 'g'), '') is not null
    group by history.content_id
    having min(nullif(regexp_replace(coalesce(history.price, ''), '[^0-9]', '', 'g'), '')::bigint) > 0
    on conflict (content_id) do update set lowest_price = excluded.lowest_price;
    delete from public.fanza_amateur_price_minimums minimum
    using (select content_id from old_rows union select content_id from new_rows) changed
    where minimum.content_id = changed.content_id
      and not exists (select 1 from public.fanza_amateur_price_history history where history.content_id = changed.content_id and history.price_type = 'summary' and nullif(regexp_replace(coalesce(history.price, ''), '[^0-9]', '', 'g'), '') is not null and nullif(regexp_replace(coalesce(history.price, ''), '[^0-9]', '', 'g'), '')::bigint > 0);
  else
    insert into public.fanza_amateur_price_minimums (content_id, lowest_price)
    select history.content_id, min(nullif(regexp_replace(coalesce(history.price, ''), '[^0-9]', '', 'g'), '')::bigint)
    from public.fanza_amateur_price_history history
    join (select content_id from old_rows) changed using (content_id)
    where history.price_type = 'summary'
      and nullif(regexp_replace(coalesce(history.price, ''), '[^0-9]', '', 'g'), '') is not null
    group by history.content_id
    having min(nullif(regexp_replace(coalesce(history.price, ''), '[^0-9]', '', 'g'), '')::bigint) > 0
    on conflict (content_id) do update set lowest_price = excluded.lowest_price;
    delete from public.fanza_amateur_price_minimums minimum
    using (select content_id from old_rows) changed
    where minimum.content_id = changed.content_id
      and not exists (select 1 from public.fanza_amateur_price_history history where history.content_id = changed.content_id and history.price_type = 'summary' and nullif(regexp_replace(coalesce(history.price, ''), '[^0-9]', '', 'g'), '') is not null and nullif(regexp_replace(coalesce(history.price, ''), '[^0-9]', '', 'g'), '')::bigint > 0);
  end if;
  return null;
end;
$$;

drop trigger if exists refresh_fanza_amateur_price_minimums_insert on public.fanza_amateur_price_history;
create trigger refresh_fanza_amateur_price_minimums_insert
after insert on public.fanza_amateur_price_history
referencing new table as new_rows
for each statement execute function public.refresh_fanza_amateur_price_minimums_after_insert();

drop trigger if exists refresh_fanza_amateur_price_minimums_update on public.fanza_amateur_price_history;
create trigger refresh_fanza_amateur_price_minimums_update
after update on public.fanza_amateur_price_history
referencing old table as old_rows new table as new_rows
for each statement execute function public.refresh_fanza_amateur_price_minimums_after_mutation();

drop trigger if exists refresh_fanza_amateur_price_minimums_delete on public.fanza_amateur_price_history;
create trigger refresh_fanza_amateur_price_minimums_delete
after delete on public.fanza_amateur_price_history
referencing old table as old_rows
for each statement execute function public.refresh_fanza_amateur_price_minimums_after_mutation();

create or replace function public.get_fanza_amateur_daily_record_low_count(p_day date)
returns bigint
language sql
stable
security invoker
set search_path = pg_catalog, public
as $$
  select count(*)::bigint
  from (
    select today.content_id,
      nullif(regexp_replace(coalesce(work.prices ->> 'price', ''), '[^0-9]', '', 'g'), '')::bigint as current_price,
      minimum.lowest_price
    from (
      select distinct content_id
      from public.fanza_amateur_price_history
      where observed_date_jst = p_day
        and price_type = 'summary'
    ) as today
    join public.fanza_amateur_works as work
      on work.content_id = today.content_id
     and work.is_listed is true
     and work.missing_since is null
    join public.fanza_amateur_price_minimums as minimum
      on minimum.content_id = today.content_id
  ) as daily_lows
  where current_price > 0
    and lowest_price > 0
    and current_price <= lowest_price;
$$;

create or replace function public.get_fanza_amateur_daily_updated_count(p_day date)
returns bigint
language sql
stable
security invoker
set search_path = pg_catalog, public
as $$
  select count(*)::bigint
  from public.fanza_amateur_price_history
  where observed_date_jst = p_day
    and price_type = 'summary';
$$;

create or replace function public.get_work_daily_updated_count(p_day date)
returns bigint
language sql
stable
security invoker
set search_path = pg_catalog, public
as $$
  select count(*)::bigint
  from public.work_latest_price_history
  where latest_changed_at >= (p_day::timestamp - interval '9 hours')
    and latest_changed_at < ((p_day + 1)::timestamp - interval '9 hours');
$$;

create or replace function public.get_work_daily_record_low_count(p_start timestamp, p_end timestamp)
returns bigint
language sql
stable
security invoker
set search_path = pg_catalog, public
as $$
  select count(*)::bigint
  from public.work_latest_price_history as latest
  join public.works as work using (product_id)
  where latest.latest_changed_at >= p_start
    and latest.latest_changed_at < p_end
    and work.is_bottom_price is true
    and work.price > 0
    and work.lowest_price > 0
    and case
      when work.sale_price > 0
       and work.sale_end_at > (now() at time zone 'UTC')
        then work.sale_price
      else work.price
    end <= work.lowest_price;
$$;

create or replace function public.get_work_maker_count()
returns bigint
language sql
stable
security invoker
set search_path = pg_catalog, public
as $$
  select count(distinct maker)::bigint
  from public.works
  where maker is not null and maker <> '';
$$;

revoke all on function public.get_fanza_amateur_daily_record_low_count(date) from public, anon, authenticated;
revoke all on function public.get_fanza_amateur_daily_updated_count(date) from public, anon, authenticated;
revoke all on function public.get_work_daily_updated_count(date) from public, anon, authenticated;
revoke all on function public.get_work_daily_record_low_count(timestamp, timestamp) from public, anon, authenticated;
revoke all on function public.get_work_maker_count() from public, anon, authenticated;
grant execute on function public.get_fanza_amateur_daily_record_low_count(date) to service_role;
grant execute on function public.get_fanza_amateur_daily_updated_count(date) to service_role;
grant execute on function public.get_work_daily_updated_count(date) to service_role;
grant execute on function public.get_work_daily_record_low_count(timestamp, timestamp) to service_role;
grant execute on function public.get_work_maker_count() to service_role;
