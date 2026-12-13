-- Rollback script for `supabase/migrations/202612130003_stage7_security_hardening.sql`
-- Manual emergency rollback only (stored outside `supabase/migrations/` so it is not auto-applied).
-- Note: Intentionally does NOT restore any direct `anon` grant on `migrate_local_puzzle_stats`.

-- 1. Restore original `avatars_public_read` policy and remove `avatars_authenticated_select_own`
DROP POLICY IF EXISTS avatars_authenticated_select_own ON storage.objects;
DROP POLICY IF EXISTS avatars_public_read ON storage.objects;

CREATE POLICY avatars_public_read
  ON storage.objects
  FOR SELECT
  TO public
  USING (bucket_id = 'avatars');

-- 2. Restore default PUBLIC EXECUTE privilege on `public.handle_new_user()` (as in 0001)
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO PUBLIC;

-- 3. Restore original `public.migrate_local_puzzle_stats(...)` definition from 0002 (lines 467-627)
CREATE OR REPLACE FUNCTION public.migrate_local_puzzle_stats(
  p_solved_ids text[],
  p_correct_solutions integer,
  p_errors integer,
  p_current_streak integer,
  p_best_streak integer,
  p_hints_used integer,
  p_session_points integer,
  p_attempts jsonb DEFAULT '[]'::jsonb
)
RETURNS public.puzzle_stats
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid;
  v_stats public.puzzle_stats;
  v_item jsonb;
  v_clean_ids text[] := '{}'::text[];
  v_merged_ids text[];
  v_candidate_id text;
  v_attempt_id text;
  v_puzzle_id text;
  v_outcome text;
  v_category text;
  v_rating integer;
  v_attempts_count integer;
  v_hints integer;
  v_completed_at timestamptz;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF jsonb_typeof(COALESCE(p_attempts, '[]'::jsonb)) <> 'array'
     OR jsonb_array_length(COALESCE(p_attempts, '[]'::jsonb)) > 50 THEN
    RAISE EXCEPTION 'Invalid migration attempts payload' USING ERRCODE = '22023';
  END IF;

  IF p_correct_solutions < 0 OR p_correct_solutions > 50000
     OR p_errors < 0 OR p_errors > 100000
     OR p_current_streak < 0 OR p_current_streak > 10000
     OR p_best_streak < 0 OR p_best_streak > 10000
     OR p_hints_used < 0 OR p_hints_used > 100000
     OR p_session_points < 0 OR p_session_points > 1000000 THEN
    RAISE EXCEPTION 'Migration stats out of allowed bounds' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.puzzle_stats (user_id)
  VALUES (v_user_id)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT * INTO v_stats
  FROM public.puzzle_stats
  WHERE user_id = v_user_id
  FOR UPDATE;

  IF p_solved_ids IS NOT NULL THEN
    FOREACH v_candidate_id IN ARRAY p_solved_ids
    LOOP
      v_candidate_id := btrim(COALESCE(v_candidate_id, ''));
      IF char_length(v_candidate_id) BETWEEN 1 AND 64
         AND NOT (v_candidate_id = ANY (v_clean_ids)) THEN
        v_clean_ids := array_append(v_clean_ids, v_candidate_id);
      END IF;
    END LOOP;
  END IF;

  SELECT COALESCE(array_agg(DISTINCT x), '{}'::text[])
  INTO v_merged_ids
  FROM unnest(COALESCE(v_stats.solved_ids, '{}'::text[]) || v_clean_ids) AS t(x);

  -- Insert deduplicated recent history attempts idempotently
  FOR v_item IN SELECT value FROM jsonb_array_elements(COALESCE(p_attempts, '[]'::jsonb))
  LOOP
    v_attempt_id := btrim(COALESCE(v_item ->> 'clientAttemptId', ''));
    v_puzzle_id := btrim(COALESCE(v_item ->> 'puzzleId', ''));
    v_outcome := COALESCE(v_item ->> 'outcome', '');
    v_category := COALESCE(v_item ->> 'category', 'tactics');
    v_rating := LEAST(3500, GREATEST(100, COALESCE((v_item ->> 'rating')::integer, 1200)));
    v_attempts_count := LEAST(100, GREATEST(0, COALESCE((v_item ->> 'attempts')::integer, 1)));
    v_hints := LEAST(3, GREATEST(0, COALESCE((v_item ->> 'hintsUsed')::integer, 0)));
    v_completed_at := COALESCE((v_item ->> 'completedAt')::timestamptz, now());

    IF char_length(v_attempt_id) BETWEEN 1 AND 128
       AND char_length(v_puzzle_id) BETWEEN 1 AND 64
       AND v_outcome IN ('solved', 'failed', 'revealed')
       AND v_category IN (
         'tactics', 'mate1', 'mate2', 'mate3', 'fork',
         'pin', 'discovered_attack', 'defense', 'endgame'
       ) THEN
      INSERT INTO public.puzzle_attempts (
        user_id,
        client_attempt_id,
        puzzle_id,
        puzzle_title,
        category,
        puzzle_rating,
        outcome,
        is_solved,
        attempts_count,
        wrong_moves_count,
        hints_used,
        time_spent_seconds,
        points_awarded,
        completed_at
      )
      VALUES (
        v_user_id,
        v_attempt_id,
        v_puzzle_id,
        left(btrim(COALESCE(v_item ->> 'title', '')), 160),
        v_category,
        v_rating,
        v_outcome,
        (v_outcome = 'solved'),
        v_attempts_count,
        0,
        v_hints,
        0,
        0,
        v_completed_at
      )
      ON CONFLICT (user_id, client_attempt_id) DO NOTHING;
    END IF;
  END LOOP;

  -- Idempotent floor/merge update (never blindly sums repeated calls)
  UPDATE public.puzzle_stats
  SET
    solved_ids = v_merged_ids,
    solved_count = COALESCE(array_length(v_merged_ids, 1), 0),
    correct_solutions = GREATEST(v_stats.correct_solutions, p_correct_solutions),
    attempted_count = GREATEST(
      v_stats.attempted_count,
      (SELECT count(*)::integer FROM public.puzzle_attempts WHERE user_id = v_user_id)
    ),
    errors_count = GREATEST(v_stats.errors_count, p_errors),
    current_streak = CASE
      WHEN v_stats.attempted_count = 0 THEN LEAST(p_current_streak, GREATEST(p_best_streak, v_stats.best_streak))
      ELSE v_stats.current_streak
    END,
    best_streak = GREATEST(v_stats.best_streak, p_best_streak, v_stats.current_streak),
    hints_used = GREATEST(v_stats.hints_used, p_hints_used),
    session_points = GREATEST(v_stats.session_points, p_session_points),
    updated_at = now()
  WHERE user_id = v_user_id
  RETURNING * INTO v_stats;

  RETURN v_stats;
END;
$$;

REVOKE ALL ON FUNCTION public.migrate_local_puzzle_stats(
  text[], integer, integer, integer, integer, integer, integer, jsonb
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.migrate_local_puzzle_stats(
  text[], integer, integer, integer, integer, integer, integer, jsonb
) TO authenticated;
