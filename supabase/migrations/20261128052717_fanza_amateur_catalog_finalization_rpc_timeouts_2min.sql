alter function public.prune_fanza_amateur_price_history()
  set statement_timeout to '2min';

alter function public.refresh_fanza_amateur_taxonomy()
  set statement_timeout to '2min';

alter function public.refresh_fanza_amateur_entity_works()
  set statement_timeout to '2min';

alter function public.refresh_fanza_amateur_campaigns()
  set statement_timeout to '2min';
