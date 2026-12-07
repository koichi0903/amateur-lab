-- Ordered, narrow index for keyset paging over published work sitemap entries.
CREATE INDEX IF NOT EXISTS works_sitemap_quality_id_idx
  ON public.works (id)
  WHERE (stage IS NULL OR stage <> 'DISCONTINUED')
    AND price >= 1
    AND image_url IS NOT NULL AND image_url <> ''
    AND affiliate_url IS NOT NULL AND affiliate_url <> '';
