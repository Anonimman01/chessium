-- Chessium — Stage 7, Phase 2B
-- Cloud Preferences Guard, Saved Analyses, Puzzle Attempts, Puzzle Stats,
-- Row Level Security, and Transactional RPC Functions.

-- 1. Tighten public.profiles.preferences size guard and owner-only SELECT RLS
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'profiles_preferences_size_chk'
      AND conrelid = 'public.profiles'::regclass
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_preferences_size_chk
      CHECK (octet_length(preferences::text) <= 16384);
  END IF;
END;
$$;

DROP POLICY IF EXISTS profiles_select_authenticated ON public.profiles;
DROP POLICY IF EXISTS profiles_select_own ON public.profiles;
CREATE POLICY profiles_select_own
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = id);

-- 2. Saved chess analyses (mirrors local SavedAnalysisEntry + AnalysisSessionState)
CREATE TABLE IF NOT EXISTS public.saved_analyses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  client_sync_id text NOT NULL,
  title text NOT NULL,
  moves_count integer NOT NULL DEFAULT 0,
  opening_name text,
  result text NOT NULL DEFAULT '*',
  game_data jsonb NOT NULL,
  analysis_data jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT saved_analyses_client_sync_id_chk
    CHECK (char_length(btrim(client_sync_id)) BETWEEN 1 AND 128),
  CONSTRAINT saved_analyses_title_chk
    CHECK (char_length(btrim(title)) BETWEEN 1 AND 160),
  CONSTRAINT saved_analyses_moves_count_chk
    CHECK (moves_count >= 0 AND moves_count <= 2000),
  CONSTRAINT saved_analyses_opening_name_chk
    CHECK (opening_name IS NULL OR char_length(opening_name) <= 160),
  CONSTRAINT saved_analyses_result_chk
    CHECK (char_length(result) BETWEEN 1 AND 16),
  CONSTRAINT saved_analyses_game_data_obj_chk
    CHECK (
      jsonb_typeof(game_data) = 'object'
      AND octet_length(game_data::text) <= 32768
    ),
  CONSTRAINT saved_analyses_analysis_data_obj_chk
    CHECK (
      jsonb_typeof(analysis_data) = 'object'
      AND octet_length(analysis_data::text) <= 524288
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS saved_analyses_user_sync_id_uidx
  ON public.saved_analyses (user_id, client_sync_id);

CREATE INDEX IF NOT EXISTS saved_analyses_user_updated_idx
  ON public.saved_analyses (user_id, updated_at DESC);

CREATE OR REPLACE FUNCTION public.saved_analyses_before_update_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'Cannot modify immutable column saved_analyses.id'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'Cannot modify immutable column saved_analyses.user_id'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Cannot modify immutable column saved_analyses.created_at'
      USING ERRCODE = '42501';
  END IF;

  NEW.title := btrim(regexp_replace(NEW.title, '[[:cntrl:]]', '', 'g'));
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_saved_analyses_before_update_guard ON public.saved_analyses;
CREATE TRIGGER trg_saved_analyses_before_update_guard
  BEFORE UPDATE ON public.saved_analyses
  FOR EACH ROW
  EXECUTE FUNCTION public.saved_analyses_before_update_guard();

ALTER TABLE public.saved_analyses ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.saved_analyses FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.saved_analyses TO authenticated;

DROP POLICY IF EXISTS saved_analyses_select_own ON public.saved_analyses;
CREATE POLICY saved_analyses_select_own
  ON public.saved_analyses
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS saved_analyses_insert_own ON public.saved_analyses;
CREATE POLICY saved_analyses_insert_own
  ON public.saved_analyses
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS saved_analyses_update_own ON public.saved_analyses;
CREATE POLICY saved_analyses_update_own
  ON public.saved_analyses
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS saved_analyses_delete_own ON public.saved_analyses;
CREATE POLICY saved_analyses_delete_own
  ON public.saved_analyses
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- 3. Puzzle attempts history
CREATE TABLE IF NOT EXISTS public.puzzle_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  client_attempt_id text NOT NULL,
  puzzle_id text NOT NULL,
  puzzle_title text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'tactics',
  puzzle_rating integer NOT NULL DEFAULT 1200,
  outcome text NOT NULL,
  is_solved boolean NOT NULL,
  attempts_count integer NOT NULL DEFAULT 1,
  wrong_moves_count integer NOT NULL DEFAULT 0,
  hints_used integer NOT NULL DEFAULT 0,
  time_spent_seconds integer NOT NULL DEFAULT 0,
  points_awarded integer NOT NULL DEFAULT 0,
  completed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT puzzle_attempts_client_id_chk
    CHECK (char_length(btrim(client_attempt_id)) BETWEEN 1 AND 128),
  CONSTRAINT puzzle_attempts_puzzle_id_chk
    CHECK (char_length(btrim(puzzle_id)) BETWEEN 1 AND 64),
  CONSTRAINT puzzle_attempts_title_chk
    CHECK (char_length(puzzle_title) <= 160),
  CONSTRAINT puzzle_attempts_category_chk
    CHECK (
      category IN (
        'tactics',
        'mate1',
        'mate2',
        'mate3',
        'fork',
        'pin',
        'discovered_attack',
        'defense',
        'endgame'
      )
    ),
  CONSTRAINT puzzle_attempts_rating_chk
    CHECK (puzzle_rating BETWEEN 100 AND 3500),
  CONSTRAINT puzzle_attempts_outcome_chk
    CHECK (outcome IN ('solved', 'failed', 'revealed')),
  CONSTRAINT puzzle_attempts_solved_consistency_chk
    CHECK (is_solved = (outcome = 'solved')),
  CONSTRAINT puzzle_attempts_counts_chk
    CHECK (
      attempts_count BETWEEN 0 AND 100
      AND wrong_moves_count BETWEEN 0 AND 100
      AND hints_used BETWEEN 0 AND 3
      AND time_spent_seconds BETWEEN 0 AND 86400
      AND points_awarded BETWEEN 0 AND 100
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS puzzle_attempts_user_client_id_uidx
  ON public.puzzle_attempts (user_id, client_attempt_id);

CREATE INDEX IF NOT EXISTS puzzle_attempts_user_completed_idx
  ON public.puzzle_attempts (user_id, completed_at DESC);

CREATE INDEX IF NOT EXISTS puzzle_attempts_user_puzzle_idx
  ON public.puzzle_attempts (user_id, puzzle_id);

ALTER TABLE public.puzzle_attempts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.puzzle_attempts FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.puzzle_attempts TO authenticated;

DROP POLICY IF EXISTS puzzle_attempts_select_own ON public.puzzle_attempts;
CREATE POLICY puzzle_attempts_select_own
  ON public.puzzle_attempts
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS puzzle_attempts_insert_deny ON public.puzzle_attempts;
CREATE POLICY puzzle_attempts_insert_deny
  ON public.puzzle_attempts
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (false);

DROP POLICY IF EXISTS puzzle_attempts_update_deny ON public.puzzle_attempts;
CREATE POLICY puzzle_attempts_update_deny
  ON public.puzzle_attempts
  FOR UPDATE
  TO anon, authenticated
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS puzzle_attempts_delete_deny ON public.puzzle_attempts;
CREATE POLICY puzzle_attempts_delete_deny
  ON public.puzzle_attempts
  FOR DELETE
  TO anon, authenticated
  USING (false);

-- 4. Aggregated per-user puzzle statistics (mirrors local PuzzleStats)
CREATE TABLE IF NOT EXISTS public.puzzle_stats (
  user_id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  solved_count integer NOT NULL DEFAULT 0,
  correct_solutions integer NOT NULL DEFAULT 0,
  attempted_count integer NOT NULL DEFAULT 0,
  errors_count integer NOT NULL DEFAULT 0,
  current_streak integer NOT NULL DEFAULT 0,
  best_streak integer NOT NULL DEFAULT 0,
  hints_used integer NOT NULL DEFAULT 0,
  session_points integer NOT NULL DEFAULT 0,
  solved_ids text[] NOT NULL DEFAULT '{}'::text[],
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT puzzle_stats_non_negative_chk
    CHECK (
      solved_count >= 0
      AND correct_solutions >= 0
      AND attempted_count >= 0
      AND errors_count >= 0
      AND current_streak >= 0
      AND best_streak >= current_streak
      AND hints_used >= 0
      AND session_points >= 0
      AND (array_length(solved_ids, 1) IS NULL OR array_length(solved_ids, 1) <= 5000)
    )
);

ALTER TABLE public.puzzle_stats ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.puzzle_stats FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.puzzle_stats TO authenticated;

DROP POLICY IF EXISTS puzzle_stats_select_own ON public.puzzle_stats;
CREATE POLICY puzzle_stats_select_own
  ON public.puzzle_stats
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS puzzle_stats_insert_deny ON public.puzzle_stats;
CREATE POLICY puzzle_stats_insert_deny
  ON public.puzzle_stats
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (false);

DROP POLICY IF EXISTS puzzle_stats_update_deny ON public.puzzle_stats;
CREATE POLICY puzzle_stats_update_deny
  ON public.puzzle_stats
  FOR UPDATE
  TO anon, authenticated
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS puzzle_stats_delete_deny ON public.puzzle_stats;
CREATE POLICY puzzle_stats_delete_deny
  ON public.puzzle_stats
  FOR DELETE
  TO anon, authenticated
  USING (false);

-- 5. Transactional RPC: record_puzzle_attempt (idempotent + server-computed points/stats)
CREATE OR REPLACE FUNCTION public.record_puzzle_attempt(
  p_client_attempt_id text,
  p_puzzle_id text,
  p_puzzle_title text,
  p_category text,
  p_puzzle_rating integer,
  p_outcome text,
  p_attempts_count integer,
  p_wrong_moves_count integer,
  p_hints_used integer,
  p_time_spent_seconds integer,
  p_completed_at timestamptz DEFAULT now()
)
RETURNS public.puzzle_stats
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid;
  v_clean_attempt_id text;
  v_clean_puzzle_id text;
  v_clean_title text;
  v_is_solved boolean;
  v_points integer;
  v_inserted_count integer := 0;
  v_stats public.puzzle_stats;
  v_next_solved_ids text[];
  v_next_streak integer;
  v_next_best integer;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  v_clean_attempt_id := btrim(COALESCE(p_client_attempt_id, ''));
  v_clean_puzzle_id := btrim(COALESCE(p_puzzle_id, ''));
  v_clean_title := btrim(regexp_replace(COALESCE(p_puzzle_title, ''), '[[:cntrl:]]', '', 'g'));

  IF char_length(v_clean_attempt_id) < 1 OR char_length(v_clean_attempt_id) > 128 THEN
    RAISE EXCEPTION 'Invalid client_attempt_id' USING ERRCODE = '22023';
  END IF;
  IF char_length(v_clean_puzzle_id) < 1 OR char_length(v_clean_puzzle_id) > 64 THEN
    RAISE EXCEPTION 'Invalid puzzle_id' USING ERRCODE = '22023';
  END IF;
  IF p_outcome NOT IN ('solved', 'failed', 'revealed') THEN
    RAISE EXCEPTION 'Invalid puzzle outcome' USING ERRCODE = '22023';
  END IF;
  IF p_category NOT IN (
    'tactics', 'mate1', 'mate2', 'mate3', 'fork',
    'pin', 'discovered_attack', 'defense', 'endgame'
  ) THEN
    RAISE EXCEPTION 'Invalid puzzle category' USING ERRCODE = '22023';
  END IF;
  IF p_puzzle_rating < 100 OR p_puzzle_rating > 3500 THEN
    RAISE EXCEPTION 'Invalid puzzle_rating' USING ERRCODE = '22023';
  END IF;
  IF p_attempts_count < 0 OR p_attempts_count > 100
     OR p_wrong_moves_count < 0 OR p_wrong_moves_count > 100
     OR p_hints_used < 0 OR p_hints_used > 3
     OR p_time_spent_seconds < 0 OR p_time_spent_seconds > 86400 THEN
    RAISE EXCEPTION 'Attempt metrics out of range' USING ERRCODE = '22023';
  END IF;

  v_is_solved := (p_outcome = 'solved');

  -- Server-side deterministic points formula matching Chessium calculatePuzzleSessionPoints
  IF v_is_solved THEN
    v_points := GREATEST(
      5,
      GREATEST(10, round(p_puzzle_rating::numeric / 40.0)::integer)
      - (p_wrong_moves_count * 6 + p_hints_used * 5)
    );
  ELSE
    v_points := 0;
  END IF;

  INSERT INTO public.puzzle_stats (user_id)
  VALUES (v_user_id)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT * INTO v_stats
  FROM public.puzzle_stats
  WHERE user_id = v_user_id
  FOR UPDATE;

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
    v_clean_attempt_id,
    v_clean_puzzle_id,
    left(v_clean_title, 160),
    p_category,
    p_puzzle_rating,
    p_outcome,
    v_is_solved,
    p_attempts_count,
    p_wrong_moves_count,
    p_hints_used,
    p_time_spent_seconds,
    v_points,
    COALESCE(p_completed_at, now())
  )
  ON CONFLICT (user_id, client_attempt_id) DO NOTHING;

  GET DIAGNOSTICS v_inserted_count = ROW_COUNT;

  -- Idempotent: if attempt already existed, return current stats unchanged
  IF v_inserted_count = 0 THEN
    RETURN v_stats;
  END IF;

  IF v_is_solved AND NOT (v_clean_puzzle_id = ANY (v_stats.solved_ids)) THEN
    v_next_solved_ids := array_append(v_stats.solved_ids, v_clean_puzzle_id);
  ELSE
    v_next_solved_ids := v_stats.solved_ids;
  END IF;

  IF v_is_solved AND p_wrong_moves_count = 0 THEN
    v_next_streak := v_stats.current_streak + 1;
  ELSIF v_is_solved THEN
    v_next_streak := 1;
  ELSE
    v_next_streak := 0;
  END IF;

  v_next_best := GREATEST(v_stats.best_streak, v_next_streak);

  UPDATE public.puzzle_stats
  SET
    solved_ids = v_next_solved_ids,
    solved_count = COALESCE(array_length(v_next_solved_ids, 1), 0),
    correct_solutions = v_stats.correct_solutions + CASE WHEN v_is_solved THEN 1 ELSE 0 END,
    attempted_count = v_stats.attempted_count + 1,
    errors_count = v_stats.errors_count + p_wrong_moves_count + CASE WHEN v_is_solved THEN 0 ELSE 1 END,
    current_streak = v_next_streak,
    best_streak = v_next_best,
    hints_used = v_stats.hints_used + p_hints_used,
    session_points = v_stats.session_points + v_points,
    updated_at = now()
  WHERE user_id = v_user_id
  RETURNING * INTO v_stats;

  RETURN v_stats;
END;
$$;

REVOKE ALL ON FUNCTION public.record_puzzle_attempt(
  text, text, text, text, integer, text, integer, integer, integer, integer, timestamptz
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_puzzle_attempt(
  text, text, text, text, integer, text, integer, integer, integer, integer, timestamptz
) TO authenticated;

-- 6. Transactional RPC: migrate_local_puzzle_stats (idempotent merge of local stats & history)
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

-- 7. Transactional RPC: reset_own_puzzle_stats
CREATE OR REPLACE FUNCTION public.reset_own_puzzle_stats()
RETURNS public.puzzle_stats
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid;
  v_stats public.puzzle_stats;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.puzzle_attempts
  WHERE user_id = v_user_id;

  INSERT INTO public.puzzle_stats (
    user_id,
    solved_count,
    correct_solutions,
    attempted_count,
    errors_count,
    current_streak,
    best_streak,
    hints_used,
    session_points,
    solved_ids,
    updated_at
  )
  VALUES (
    v_user_id, 0, 0, 0, 0, 0, 0, 0, 0, '{}'::text[], now()
  )
  ON CONFLICT (user_id) DO UPDATE
  SET
    solved_count = 0,
    correct_solutions = 0,
    attempted_count = 0,
    errors_count = 0,
    current_streak = 0,
    best_streak = 0,
    hints_used = 0,
    session_points = 0,
    solved_ids = '{}'::text[],
    updated_at = now()
  RETURNING * INTO v_stats;

  RETURN v_stats;
END;
$$;

REVOKE ALL ON FUNCTION public.reset_own_puzzle_stats() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reset_own_puzzle_stats() TO authenticated;
