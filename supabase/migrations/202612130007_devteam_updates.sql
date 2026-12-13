-- Chessium — Stage 10: Official DevTeam Updates Broadcast Channel
-- 1. `public.devteam_updates` (readable by anon & authenticated; insert/delete strictly admin-only via `public.is_admin()`).

CREATE TABLE IF NOT EXISTS public.devteam_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  body text NOT NULL,
  author_id uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT devteam_updates_body_chk
    CHECK (char_length(btrim(body)) BETWEEN 1 AND 2000)
);

CREATE INDEX IF NOT EXISTS devteam_updates_created_idx
  ON public.devteam_updates (created_at ASC);

ALTER TABLE public.devteam_updates ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.devteam_updates FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.devteam_updates TO anon, authenticated;
GRANT INSERT, DELETE ON TABLE public.devteam_updates TO authenticated;

DROP POLICY IF EXISTS devteam_updates_select_all ON public.devteam_updates;
CREATE POLICY devteam_updates_select_all
  ON public.devteam_updates
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS devteam_updates_admin_insert ON public.devteam_updates;
CREATE POLICY devteam_updates_admin_insert
  ON public.devteam_updates
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS devteam_updates_admin_delete ON public.devteam_updates;
CREATE POLICY devteam_updates_admin_delete
  ON public.devteam_updates
  FOR DELETE
  TO authenticated
  USING (public.is_admin());
