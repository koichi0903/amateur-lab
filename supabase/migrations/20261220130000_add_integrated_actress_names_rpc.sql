drop function if exists public.get_integrated_actress_names();

create function public.get_integrated_actress_names()
returns text[]
language sql
stable
security invoker
set search_path = public
as $$
  select coalesce(array_agg(names.standard_actress_name order by names.standard_actress_name), '{}'::text[])
  from (
    select distinct standard_actress_name
    from public.fanza_amateur_performer_matches
    where verification_status = 'confirmed'
      and standard_actress_name is not null
  ) as names;
$$;

revoke all on function public.get_integrated_actress_names() from public;
grant execute on function public.get_integrated_actress_names() to service_role;
