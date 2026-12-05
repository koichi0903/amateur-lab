create table if not exists public.work_latest_price_history (
  product_id text primary key,
  latest_changed_at timestamp without time zone not null
);

alter table public.work_latest_price_history enable row level security;
revoke all on table public.work_latest_price_history from public, anon, authenticated;
grant select on table public.work_latest_price_history to service_role;

create or replace function public.refresh_work_latest_price_history(p_product_id text)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_latest timestamp without time zone;
begin
  if p_product_id is null then
    return;
  end if;

  select max(changed_at)
  into v_latest
  from public.price_history
  where product_id = p_product_id;

  if v_latest is null then
    delete from public.work_latest_price_history where product_id = p_product_id;
  else
    insert into public.work_latest_price_history (product_id, latest_changed_at)
    values (p_product_id, v_latest)
    on conflict (product_id) do update
      set latest_changed_at = excluded.latest_changed_at;
  end if;
end;
$$;

revoke all on function public.refresh_work_latest_price_history(text) from public, anon, authenticated, service_role;

create or replace function public.capture_work_latest_price_history_insert()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  insert into public.work_latest_price_history (product_id, latest_changed_at)
  select product_id, max(changed_at)
  from new_rows
  where product_id is not null and changed_at is not null
  group by product_id
  on conflict (product_id) do update
    set latest_changed_at = greatest(
      public.work_latest_price_history.latest_changed_at,
      excluded.latest_changed_at
    );
  return null;
end;
$$;

revoke all on function public.capture_work_latest_price_history_insert() from public, anon, authenticated, service_role;

create or replace function public.refresh_work_latest_price_history_mutation()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.refresh_work_latest_price_history(old.product_id);
    return old;
  end if;

  if old.product_id is distinct from new.product_id then
    perform public.refresh_work_latest_price_history(old.product_id);
  end if;
  perform public.refresh_work_latest_price_history(new.product_id);
  return new;
end;
$$;

revoke all on function public.refresh_work_latest_price_history_mutation() from public, anon, authenticated, service_role;

drop trigger if exists capture_work_latest_price_history_insert on public.price_history;
create trigger capture_work_latest_price_history_insert
after insert on public.price_history
referencing new table as new_rows
for each statement
execute function public.capture_work_latest_price_history_insert();

drop trigger if exists refresh_work_latest_price_history_update on public.price_history;
create trigger refresh_work_latest_price_history_update
after update of product_id, changed_at on public.price_history
for each row
execute function public.refresh_work_latest_price_history_mutation();

drop trigger if exists refresh_work_latest_price_history_delete on public.price_history;
create trigger refresh_work_latest_price_history_delete
after delete on public.price_history
for each row
execute function public.refresh_work_latest_price_history_mutation();

insert into public.work_latest_price_history (product_id, latest_changed_at)
select product_id, max(changed_at)
from public.price_history
where product_id is not null and changed_at is not null
group by product_id
on conflict (product_id) do update
  set latest_changed_at = greatest(
    public.work_latest_price_history.latest_changed_at,
    excluded.latest_changed_at
  );
