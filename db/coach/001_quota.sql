BEGIN;
CREATE TABLE IF NOT EXISTS coach_global_day (
  day date PRIMARY KEY, used integer NOT NULL DEFAULT 0 CHECK (used >= 0)
);
CREATE TABLE IF NOT EXISTS coach_global_month (
  month date PRIMARY KEY, used integer NOT NULL DEFAULT 0 CHECK (used >= 0)
);
CREATE TABLE IF NOT EXISTS coach_invite_day (
  day date NOT NULL, invite_hash text NOT NULL CHECK (invite_hash ~ '^[a-f0-9]{64}$'),
  used integer NOT NULL DEFAULT 0 CHECK (used >= 0),
  PRIMARY KEY (day, invite_hash)
);
CREATE OR REPLACE FUNCTION coach_reserve(p_hash text) RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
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
  INSERT INTO coach_global_month(month) VALUES(m) ON CONFLICT DO NOTHING;
  SELECT used INTO monthly_count FROM coach_global_month WHERE month=m FOR UPDATE;
  IF monthly_count >= 100 THEN RETURN false; END IF;
  INSERT INTO coach_global_day(day) VALUES(d) ON CONFLICT DO NOTHING;
  SELECT used INTO daily_count FROM coach_global_day WHERE day=d FOR UPDATE;
  IF daily_count >= 20 THEN RETURN false; END IF;
  INSERT INTO coach_invite_day(day,invite_hash) VALUES(d,p_hash) ON CONFLICT DO NOTHING;
  SELECT used INTO invite_count FROM coach_invite_day WHERE day=d AND invite_hash=p_hash FOR UPDATE;
  IF invite_count >= 5 THEN RETURN false; END IF;
  UPDATE coach_global_month SET used=used+1 WHERE month=m;
  UPDATE coach_global_day SET used=used+1 WHERE day=d;
  UPDATE coach_invite_day SET used=used+1 WHERE day=d AND invite_hash=p_hash;
  RETURN true;
END;
$$;
ALTER TABLE coach_global_day ENABLE ROW LEVEL SECURITY;
ALTER TABLE coach_global_month ENABLE ROW LEVEL SECURITY;
ALTER TABLE coach_invite_day ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE coach_global_day, coach_global_month, coach_invite_day FROM PUBLIC;
REVOKE ALL ON FUNCTION coach_reserve(text) FROM PUBLIC;
DO $$
DECLARE role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=role_name) THEN
      EXECUTE format('REVOKE ALL ON TABLE public.coach_global_day, public.coach_global_month, public.coach_invite_day FROM %I', role_name);
      EXECUTE format('REVOKE ALL ON FUNCTION public.coach_reserve(text) FROM %I', role_name);
    END IF;
  END LOOP;
END;
$$;
COMMIT;
