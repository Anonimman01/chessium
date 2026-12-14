-- Chessium — Supabase Database Linter Performance & Security Fixes
-- Addresses:
-- 1. Performance `auth_rls_initplan` on `public.player_ratings`, `public.rating_history`, `public.devteam_updates`.
-- 2. Performance `unindexed_foreign_keys` on `public.custom_puzzles`, `public.devteam_updates`, `public.tournaments`.
-- 3. Performance `unused_index` drop for genuinely unused `public.profiles_last_seen_idx`
--    (keeps `public.puzzle_attempts_user_completed_idx`, which backs the active attempt-history query).
-- 4. Security `0029` fixes where safe:
--    - Convert `public.is_admin()` to `SECURITY INVOKER` (authenticated users can read their own `profiles.role` via `profiles_select_own`).
--    - Revoke client `EXECUTE` on deprecated/unused `public.migrate_local_puzzle_stats(...)`.
-- Note: Remaining `SECURITY DEFINER` RPCs (`is_username_available`, `get_global_leaderboard`,
-- `join_tournament`, `leave_tournament`, `record_online_rated_game`, `record_puzzle_attempt`,
-- `reset_own_puzzle_stats`, `save_active_puzzle_draft`) are intentional server-authoritative endpoints
-- required because direct table mutations / cross-user reads are blocked by RLS.

-- 1. RLS InitPlan fixes: wrap auth.uid() in (SELECT auth.uid())
DROP POLICY IF EXISTS player_ratings_select_own ON public.player_ratings;
CREATE POLICY player_ratings_select_own
  ON public.player_ratings
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS rating_history_select_own ON public.rating_history;
CREATE POLICY rating_history_select_own
  ON public.rating_history
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS devteam_updates_admin_insert ON public.devteam_updates;
CREATE POLICY devteam_updates_admin_insert
  ON public.devteam_updates
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_admin()
    AND author_id IS NOT NULL
    AND author_id = (SELECT auth.uid())
  );

-- 2. Switch public.is_admin() from SECURITY DEFINER to SECURITY INVOKER
--    and guard anon short-circuiting on public.custom_puzzles SELECT policy.
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RETURN false;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = v_uid
      AND role = 'admin'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

DROP POLICY IF EXISTS custom_puzzles_select_published_or_admin ON public.custom_puzzles;
CREATE POLICY custom_puzzles_select_published_or_admin
  ON public.custom_puzzles
  FOR SELECT
  TO anon, authenticated
  USING (
    is_published = true
    OR CASE
      WHEN (SELECT auth.uid()) IS NULL THEN false
      ELSE public.is_admin()
    END
  );

-- 3. Revoke client EXECUTE on unused legacy migration RPC
REVOKE ALL ON FUNCTION public.migrate_local_puzzle_stats(
  text[], integer, integer, integer, integer, integer, integer, jsonb
) FROM PUBLIC, anon, authenticated;

-- 4. Add covering B-tree indexes for foreign keys
CREATE INDEX IF NOT EXISTS custom_puzzles_created_by_idx
  ON public.custom_puzzles (created_by);

CREATE INDEX IF NOT EXISTS devteam_updates_author_id_idx
  ON public.devteam_updates (author_id);

CREATE INDEX IF NOT EXISTS tournaments_created_by_idx
  ON public.tournaments (created_by);

-- 5. Drop genuinely unused index (last_seen_at is never filtered/ordered by any query)
DROP INDEX IF EXISTS public.profiles_last_seen_idx;
