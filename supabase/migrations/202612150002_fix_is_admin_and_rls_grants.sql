-- Chessium — Fix HTTP 401 on public/admin queries ordering by updated_at
-- When anon (or expired-session fallback) queries custom_puzzles / learn_courses,
-- PostgreSQL can evaluate `public.is_admin()` during RLS planning. Because EXECUTE on
-- `public.is_admin()` was revoked from `anon`, Postgres raised 42501 (permission denied),
-- which PostgREST surfaces as HTTP 401.
-- `public.is_admin()` safely returns `false` when `auth.uid()` is NULL.

GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;

DROP POLICY IF EXISTS custom_puzzles_select_published_or_admin ON public.custom_puzzles;
CREATE POLICY custom_puzzles_select_published_or_admin
  ON public.custom_puzzles
  FOR SELECT
  TO anon, authenticated
  USING (
    is_published = true
    OR (
      CASE
        WHEN (SELECT auth.uid()) IS NOT NULL THEN public.is_admin()
        ELSE false
      END
    )
  );

DROP POLICY IF EXISTS learn_courses_select_published_or_admin ON public.learn_courses;
CREATE POLICY learn_courses_select_published_or_admin
  ON public.learn_courses
  FOR SELECT
  TO anon, authenticated
  USING (
    is_published = true
    OR (
      CASE
        WHEN (SELECT auth.uid()) IS NOT NULL THEN public.is_admin()
        ELSE false
      END
    )
  );
