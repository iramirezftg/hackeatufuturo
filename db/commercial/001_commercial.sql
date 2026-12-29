-- Deploy only to a dedicated commercial project, never the isolated beta database.
BEGIN;
CREATE TABLE public.commercial_members (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 terms_version text NOT NULL CHECK (length(terms_version) BETWEEN 1 AND 64),
 adult_confirmed boolean NOT NULL CHECK (adult_confirmed),
 accepted_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.commercial_orders (
 order_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES public.commercial_members(user_id) ON DELETE CASCADE,
 amount integer NOT NULL CHECK(amount=29900),
 currency text NOT NULL CHECK(currency='mxn'),
 mode text NOT NULL CHECK(mode IN ('test','live')),
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','paid','revoked','expired')),
 created_at timestamptz NOT NULL DEFAULT now(),
 session_id text UNIQUE,
 payment_intent text UNIQUE
);
CREATE UNIQUE INDEX commercial_current_order ON public.commercial_orders(user_id,mode) WHERE state IN ('pending','paid','revoked');
CREATE TABLE public.commercial_progress (
 user_id uuid NOT NULL REFERENCES public.commercial_members(user_id) ON DELETE CASCADE,
 lesson_id text NOT NULL CHECK(lesson_id IN ('cv-1','cv-2','cv-3','portfolio-1','portfolio-2','portfolio-3','interview-1','interview-2','interview-3')),
 completed boolean NOT NULL,
 PRIMARY KEY(user_id,lesson_id)
);
ALTER TABLE public.commercial_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commercial_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commercial_progress ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.commercial_members,public.commercial_orders,public.commercial_progress FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT,UPDATE ON public.commercial_members,public.commercial_orders,public.commercial_progress TO service_role;
CREATE FUNCTION public.commercial_begin_order(p_user uuid,p_mode text,p_terms text) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE r public.commercial_orders;
BEGIN
 PERFORM 1 FROM public.commercial_members WHERE user_id=p_user AND terms_version=p_terms AND adult_confirmed FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('state','forbidden'); END IF;
 SELECT * INTO r FROM public.commercial_orders WHERE user_id=p_user AND mode=p_mode AND state IN ('pending','paid','revoked') FOR UPDATE;
 IF NOT FOUND THEN INSERT INTO public.commercial_orders(user_id,amount,currency,mode) VALUES(p_user,29900,'mxn',p_mode) RETURNING * INTO r; END IF;
 RETURN to_jsonb(r);
END $$;
CREATE FUNCTION public.commercial_set_session(p_order uuid,p_session text) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
BEGIN
 UPDATE public.commercial_orders SET session_id=p_session WHERE order_id=p_order AND state='pending' AND (session_id IS NULL OR session_id=p_session);
 RETURN FOUND;
END $$;
CREATE FUNCTION public.commercial_apply_payment(p_order uuid,p_user uuid,p_mode text,p_session text,p_intent text,p_state text) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE r public.commercial_orders;
BEGIN
 SELECT * INTO r FROM public.commercial_orders WHERE order_id=p_order AND user_id=p_user AND mode=p_mode FOR UPDATE;
 IF NOT FOUND OR r.session_id IS DISTINCT FROM p_session OR p_state NOT IN ('paid','revoked','expired') THEN RETURN false; END IF;
 IF r.payment_intent IS NOT NULL AND r.payment_intent IS DISTINCT FROM p_intent THEN RETURN false; END IF;
 -- Revocation is deliberately terminal; a refund or dispute cannot be overwritten by replayed completion.
 IF r.state='revoked' THEN RETURN true; END IF;
 IF p_state='expired' THEN
  IF r.state='pending' THEN UPDATE public.commercial_orders SET state='expired' WHERE order_id=p_order; END IF;
  RETURN true;
 END IF;
 IF r.state='expired' OR p_intent IS NULL THEN RETURN false; END IF;
 UPDATE public.commercial_orders SET state=p_state,payment_intent=p_intent WHERE order_id=p_order;
 RETURN true;
END $$;
CREATE FUNCTION public.commercial_save_progress(p_user uuid,p_mode text,p_terms text,p_lesson text,p_completed boolean) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.commercial_members WHERE user_id=p_user AND adult_confirmed AND terms_version=p_terms) THEN RETURN false; END IF;
 PERFORM 1 FROM public.commercial_orders WHERE user_id=p_user AND mode=p_mode AND state='paid' FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 INSERT INTO public.commercial_progress VALUES(p_user,p_lesson,p_completed) ON CONFLICT(user_id,lesson_id) DO UPDATE SET completed=excluded.completed;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.commercial_begin_order(uuid,text,text),public.commercial_set_session(uuid,text),public.commercial_apply_payment(uuid,uuid,text,text,text,text),public.commercial_save_progress(uuid,text,text,text,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.commercial_begin_order(uuid,text,text),public.commercial_set_session(uuid,text),public.commercial_apply_payment(uuid,uuid,text,text,text,text),public.commercial_save_progress(uuid,text,text,text,boolean) TO service_role;
COMMIT;
