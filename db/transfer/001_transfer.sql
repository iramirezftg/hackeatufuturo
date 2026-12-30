-- Apply only to a confirmed Hackea tu Futuro project. Never a Stripe sandbox or unrelated project.
-- Test/live are isolated by mode in every membership, order and progress row.
BEGIN;
CREATE TABLE public.htf_transfer_members (
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 mode text NOT NULL CHECK(mode IN ('test','live')),
 PRIMARY KEY(user_id,mode),
 terms_version text NOT NULL CHECK (length(terms_version) BETWEEN 1 AND 64),
 adult_confirmed boolean NOT NULL CHECK (adult_confirmed),
 accepted_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.htf_transfer_orders (
 order_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL,
 amount integer NOT NULL DEFAULT 29900 CHECK(amount=29900),
 currency text NOT NULL DEFAULT 'mxn' CHECK(currency='mxn'),
 mode text NOT NULL CHECK(mode IN ('test','live')),
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','paid','refunded')),
 created_at timestamptz NOT NULL DEFAULT now(),
 reviewed_at timestamptz,
 access_until timestamptz,
 reviewed_by uuid,
 payment_ref_hash text CHECK(payment_ref_hash IS NULL OR payment_ref_hash ~ '^[0-9a-f]{64}$'),
 refunded_at timestamptz,
 refunded_by uuid,
 UNIQUE(user_id,mode), UNIQUE(mode,payment_ref_hash),
 FOREIGN KEY(user_id,mode) REFERENCES public.htf_transfer_members(user_id,mode) ON DELETE RESTRICT,
 CHECK ((state='pending' AND access_until IS NULL AND reviewed_at IS NULL AND reviewed_by IS NULL AND payment_ref_hash IS NULL AND refunded_at IS NULL AND refunded_by IS NULL) OR (state='paid' AND reviewed_at IS NOT NULL AND reviewed_by IS NOT NULL AND payment_ref_hash IS NOT NULL AND refunded_at IS NULL AND refunded_by IS NULL) OR (state='refunded' AND reviewed_at IS NOT NULL AND reviewed_by IS NOT NULL AND payment_ref_hash IS NOT NULL AND refunded_at IS NOT NULL AND refunded_by IS NOT NULL))
);
CREATE TABLE public.htf_transfer_progress (
 user_id uuid NOT NULL,
 mode text NOT NULL CHECK(mode IN ('test','live')),
 lesson_id text NOT NULL CHECK(lesson_id IN ('cv-1','cv-2','cv-3','portfolio-1','portfolio-2','portfolio-3','interview-1','interview-2','interview-3')),
 completed boolean NOT NULL,
 PRIMARY KEY(user_id,mode,lesson_id),
 FOREIGN KEY(user_id,mode) REFERENCES public.htf_transfer_members(user_id,mode) ON DELETE CASCADE
);
ALTER TABLE public.htf_transfer_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.htf_transfer_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.htf_transfer_progress ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.htf_transfer_members,public.htf_transfer_orders,public.htf_transfer_progress FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT,UPDATE ON public.htf_transfer_members,public.htf_transfer_progress TO service_role;
GRANT SELECT,INSERT,UPDATE ON public.htf_transfer_orders TO service_role;
CREATE FUNCTION public.htf_transfer_begin(p_user uuid,p_mode text,p_terms text) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE r public.htf_transfer_orders;
BEGIN
 PERFORM 1 FROM public.htf_transfer_members WHERE user_id=p_user AND mode=p_mode AND terms_version=p_terms AND adult_confirmed FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('state','forbidden'); END IF;
 SELECT * INTO r FROM public.htf_transfer_orders WHERE user_id=p_user AND mode=p_mode FOR UPDATE;
 IF NOT FOUND THEN INSERT INTO public.htf_transfer_orders(user_id,mode) VALUES(p_user,p_mode) RETURNING * INTO r; END IF;
 RETURN jsonb_build_object('order_id',r.order_id,'state',r.state,'amount',r.amount,'currency',r.currency);
END $$;
CREATE FUNCTION public.htf_transfer_review(p_order uuid,p_mode text,p_owner uuid,p_action text,p_hash text,p_months integer) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE r public.htf_transfer_orders;
BEGIN
 SELECT * INTO r FROM public.htf_transfer_orders WHERE order_id=p_order AND mode=p_mode FOR UPDATE;
 IF NOT FOUND OR r.user_id=p_owner THEN RETURN false; END IF;
 IF p_action='paid' AND p_months IN (0,12) AND p_hash ~ '^[0-9a-f]{64}$' AND r.state='pending' THEN
  BEGIN
   UPDATE public.htf_transfer_orders SET state='paid',reviewed_at=now(),reviewed_by=p_owner,payment_ref_hash=p_hash,access_until=CASE WHEN p_months=12 THEN now()+make_interval(months=>12) ELSE NULL END WHERE order_id=p_order;
   RETURN true;
  EXCEPTION WHEN unique_violation THEN RETURN false; END;
 ELSIF p_action='paid' AND r.state='paid' AND r.payment_ref_hash=p_hash THEN RETURN true;
 ELSIF p_action='refunded' AND r.state='paid' THEN
  UPDATE public.htf_transfer_orders SET state='refunded',refunded_at=now(),refunded_by=p_owner WHERE order_id=p_order;
  RETURN true;
 ELSIF p_action='refunded' AND r.state='refunded' THEN RETURN true;
 END IF;
 RETURN false;
END $$;
CREATE FUNCTION public.htf_transfer_progress_save(p_user uuid,p_mode text,p_terms text,p_lesson text,p_completed boolean) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
BEGIN
 PERFORM 1 FROM public.htf_transfer_members WHERE user_id=p_user AND mode=p_mode AND adult_confirmed AND terms_version=p_terms;
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM 1 FROM public.htf_transfer_orders WHERE user_id=p_user AND mode=p_mode AND state='paid' AND (access_until IS NULL OR access_until>now()) FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 INSERT INTO public.htf_transfer_progress VALUES(p_user,p_mode,p_lesson,p_completed) ON CONFLICT(user_id,mode,lesson_id) DO UPDATE SET completed=excluded.completed;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.htf_transfer_begin(uuid,text,text),public.htf_transfer_review(uuid,text,uuid,text,text,integer),public.htf_transfer_progress_save(uuid,text,text,text,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.htf_transfer_begin(uuid,text,text),public.htf_transfer_review(uuid,text,uuid,text,text,integer),public.htf_transfer_progress_save(uuid,text,text,text,boolean) TO service_role;
COMMIT;
