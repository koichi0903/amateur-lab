alter table public.works
  add column sample_movie_error_code text;

comment on column public.works.sample_movie_error_code is
  'Latest sample movie check failure category. Null means the latest recorded check was not a transport or browser failure.';

create or replace function private.track_sample_movie_attempt_state()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    new.sample_movie_attempt_count := greatest(
      coalesce(old.sample_movie_attempt_count, 0),
      coalesce(new.sample_movie_attempt_count, 0)
    );

    -- A failure stores checked_at for observability but is not a confirmed
    -- empty result and must not consume one of the three terminal attempts.
    if new.sample_movie_url is null
       and new.sample_movie_error_code is null
       and new.sample_movie_checked_at is distinct from old.sample_movie_checked_at then
      new.sample_movie_attempt_count := least(
        coalesce(old.sample_movie_attempt_count, 0) + 1,
        3
      );
    end if;
  end if;

  if nullif(btrim(new.sample_movie_url), '') is not null then
    new.sample_movie_status := 'found';
  elsif new.sample_movie_attempt_count >= 3 then
    new.sample_movie_status := 'no_video';
  else
    new.sample_movie_status := 'pending';
  end if;

  return new;
end;
$$;

drop trigger if exists works_track_sample_movie_attempt_state on public.works;
create trigger works_track_sample_movie_attempt_state
before insert or update of sample_movie_url, sample_movie_checked_at,
  sample_movie_attempt_count, sample_movie_error_code
on public.works
for each row
execute function private.track_sample_movie_attempt_state();
