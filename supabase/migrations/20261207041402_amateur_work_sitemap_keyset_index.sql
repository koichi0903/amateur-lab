-- Narrow, ordered index for the listed amateur-work sitemap anchor and page queries.
CREATE INDEX IF NOT EXISTS fanza_amateur_works_sitemap_content_id_idx
  ON public.fanza_amateur_works (content_id)
  WHERE is_listed = true AND missing_since IS NULL;
