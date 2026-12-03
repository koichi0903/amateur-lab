alter table public.fanza_amateur_api_catalog_runs
  add column if not exists finalization_step text not null default 'pending';

alter table public.fanza_amateur_api_catalog_runs
  add constraint fanza_amateur_api_catalog_runs_finalization_step_check
  check (finalization_step in ('pending', 'prune_price_history', 'taxonomy', 'entity_works', 'campaigns', 'completed'));

drop trigger if exists fanza_amateur_taxonomy_on_catalog_run_completion
  on public.fanza_amateur_api_catalog_runs;

create trigger fanza_amateur_taxonomy_on_catalog_run_completion
after update of status on public.fanza_amateur_api_catalog_runs
for each row
when (
  old.status = 'running'
  and new.status in ('completed', 'limit_reached')
  and new.finalization_step is distinct from 'completed'
)
execute function public.refresh_fanza_amateur_taxonomy_after_catalog_run();
