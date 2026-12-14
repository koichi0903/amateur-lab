-- Support the /feed and sale campaign page queries: both filter works by
-- is_on_sale + sale_price + affiliate_url and sort by discount_rate / id.
-- Without this, both pages sequential-scan the whole works table.
create index works_on_sale_feed_idx
  on public.works (discount_rate desc nulls last, id)
  where is_on_sale = true
    and sale_price > 0
    and affiliate_url is not null
    and affiliate_url <> '';
