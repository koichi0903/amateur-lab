alter table public.myfans_creators
  add column if not exists affiliate_profile_url text not null default '';
