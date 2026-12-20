CREATE TABLE public.ua_hourly_counters (
  hour timestamptz NOT NULL,
  bucket text NOT NULL,
  count bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (hour, bucket)
);

ALTER TABLE public.ua_hourly_counters ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.increment_ua_counter(p_bucket text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
AS $$
  INSERT INTO public.ua_hourly_counters (hour, bucket, count)
  VALUES (date_trunc('hour', now()), p_bucket, 1)
  ON CONFLICT (hour, bucket)
  DO UPDATE SET count = public.ua_hourly_counters.count + 1;
$$;

GRANT EXECUTE ON FUNCTION public.increment_ua_counter(text) TO anon, authenticated, service_role;
