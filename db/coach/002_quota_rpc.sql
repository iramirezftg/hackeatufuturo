BEGIN;
CREATE OR REPLACE FUNCTION public.coach_reserve(p_hash text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  d date := (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date;
  m date := date_trunc('month', d::timestamp)::date;
  monthly_count integer;
  daily_count integer;
  invite_count integer;
BEGIN
  IF p_hash IS NULL OR p_hash !~ '^[a-f0-9]{64}$' THEN
    RETURN false;
  END IF;
  INSERT INTO public.coach_global_month(month) VALUES(m) ON CONFLICT DO NOTHING;
  SELECT used INTO monthly_count FROM public.coach_global_month WHERE month=m FOR UPDATE;
  IF monthly_count >= 100 THEN RETURN false; END IF;
  INSERT INTO public.coach_global_day(day) VALUES(d) ON CONFLICT DO NOTHING;
  SELECT used INTO daily_count FROM public.coach_global_day WHERE day=d FOR UPDATE;
  IF daily_count >= 20 THEN RETURN false; END IF;
  INSERT INTO public.coach_invite_day(day,invite_hash) VALUES(d,p_hash) ON CONFLICT DO NOTHING;
  SELECT used INTO invite_count FROM public.coach_invite_day WHERE day=d AND invite_hash=p_hash FOR UPDATE;
  IF invite_count >= 5 THEN RETURN false; END IF;
  UPDATE public.coach_global_month SET used=used+1 WHERE month=m;
  UPDATE public.coach_global_day SET used=used+1 WHERE day=d;
  UPDATE public.coach_invite_day SET used=used+1 WHERE day=d AND invite_hash=p_hash;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.coach_reserve(text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.coach_reserve(text) TO service_role;
COMMIT;
