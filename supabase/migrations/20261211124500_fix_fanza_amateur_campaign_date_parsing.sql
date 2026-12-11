create or replace function public.refresh_fanza_amateur_campaigns()
returns void
language sql
set search_path = public
as $$
  delete from public.fanza_amateur_campaigns;
  insert into public.fanza_amateur_campaigns (content_id, campaign_index, title, starts_at, ends_at)
  select
    work.content_id,
    campaign.ordinality::smallint,
    coalesce(campaign.value ->> 'title', ''),
    case
      when campaign.value ->> 'date_begin' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}( [0-9]{2}:[0-9]{2}:[0-9]{2})?$'
      then ((campaign.value ->> 'date_begin')::timestamp at time zone 'Asia/Tokyo')
      else null
    end,
    case
      when campaign.value ->> 'date_end' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}( [0-9]{2}:[0-9]{2}:[0-9]{2})?$'
      then ((campaign.value ->> 'date_end')::timestamp at time zone 'Asia/Tokyo')
      else null
    end
  from public.fanza_amateur_works as work
  cross join lateral jsonb_array_elements(
    case when jsonb_typeof(work.campaign) = 'array'
      then work.campaign else '[]'::jsonb end
  ) with ordinality as campaign(value, ordinality)
  where jsonb_typeof(work.campaign) = 'array'
    and (campaign.value ->> 'date_begin' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}( [0-9]{2}:[0-9]{2}:[0-9]{2})?$'
      or campaign.value ->> 'date_end' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}( [0-9]{2}:[0-9]{2}:[0-9]{2})?$');
$$;

select public.refresh_fanza_amateur_campaigns();
