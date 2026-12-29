BEGIN;
CREATE TABLE public.portal_members (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  active boolean NOT NULL DEFAULT false,
  adult_confirmed boolean NOT NULL DEFAULT false,
  enrolled_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.portal_progress (
  user_id uuid NOT NULL REFERENCES public.portal_members(user_id) ON DELETE CASCADE,
  lesson_id text NOT NULL CHECK (lesson_id IN ('cv-1','cv-2','cv-3','portfolio-1','portfolio-2','portfolio-3','interview-1','interview-2','interview-3')),
  completed boolean NOT NULL DEFAULT false,
  PRIMARY KEY(user_id,lesson_id)
);
ALTER TABLE public.portal_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_progress ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.portal_members, public.portal_progress FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.portal_members TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.portal_progress TO authenticated;
CREATE POLICY portal_member_read ON public.portal_members FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()) AND active AND adult_confirmed);
CREATE POLICY portal_progress_read ON public.portal_progress FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()) AND EXISTS (SELECT 1 FROM public.portal_members AS m WHERE m.user_id=portal_progress.user_id AND m.active AND m.adult_confirmed));
CREATE POLICY portal_progress_insert ON public.portal_progress FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()) AND EXISTS (SELECT 1 FROM public.portal_members AS m WHERE m.user_id=portal_progress.user_id AND m.active AND m.adult_confirmed));
CREATE POLICY portal_progress_update ON public.portal_progress FOR UPDATE TO authenticated USING (user_id = (SELECT auth.uid()) AND EXISTS (SELECT 1 FROM public.portal_members AS m WHERE m.user_id=portal_progress.user_id AND m.active AND m.adult_confirmed)) WITH CHECK (user_id = (SELECT auth.uid()) AND EXISTS (SELECT 1 FROM public.portal_members AS m WHERE m.user_id=portal_progress.user_id AND m.active AND m.adult_confirmed));
COMMIT;
