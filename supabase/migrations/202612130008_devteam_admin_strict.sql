-- Chessium — Strict Supabase Admin Role Enforcement for DevTeam Broadcasts
-- Ensures only authenticated users with `public.profiles.role = 'admin'` (verified via `public.is_admin()`)
-- can insert or delete DevTeam messages, and binds `author_id` on insert to `auth.uid()`.

REVOKE UPDATE ON TABLE public.devteam_updates FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS devteam_updates_admin_insert ON public.devteam_updates;
CREATE POLICY devteam_updates_admin_insert
  ON public.devteam_updates
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_admin()
    AND author_id IS NOT NULL
    AND author_id = auth.uid()
  );

DROP POLICY IF EXISTS devteam_updates_admin_delete ON public.devteam_updates;
CREATE POLICY devteam_updates_admin_delete
  ON public.devteam_updates
  FOR DELETE
  TO authenticated
  USING (public.is_admin());
