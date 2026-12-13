-- Chessium — Stage 7, Phase 2B+
-- Cross-device unfinished puzzle draft sync (`active_draft`) and
-- cross-device pre-reset offline replay protection (`last_reset_at`).

-- 1. Extend public.puzzle_stats with nullable `active_draft` and `last_reset_at`
ALTER TABLE public.puzzle_stats
  ADD COLUMN IF NOT EXISTS active_draft jsonb DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS last_reset_at timestamptz DEFAULT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'puzzle_stats_active_draft_chk'
      AND conrelid = 'public.puzzle_stats'::regclass
  ) THEN
    ALTER TABLE public.puzzle_stats
      ADD CONSTRAINT puzzle_stats_active_draft_chk
      CHECK (
        active_draft IS NULL
        OR (
          jsonb_typeof(active_draft) = 'object'
          AND octet_length(active_draft::text) <= 8192
        )
      );
  END IF;
END;
$$;

-- 2. Dedicated RPC: save_active_puzzle_draft (persists or clears unfinished draft without touching puzzle_attempts)
CREATE OR REPLACE FUNCTION public.save_active_puzzle_draft(
  p_draft jsonb DEFAULT NULL
)
RETURNS public.puzzle_stats
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid;
  v_stats public.puzzle_stats;
  v_puzzle_id text;
  v_orientation text;
  v_status text;
  v_current_ply integer;
  v_wrong_moves integer;
  v_hints_used integer;
  v_elapsed_seconds integer;
  v_updated_at timestamptz;
  v_existing_updated_at timestamptz;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.puzzle_stats (user_id)
  VALUES (v_user_id)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT * INTO v_stats
  FROM public.puzzle_stats
  WHERE user_id = v_user_id
  FOR UPDATE;

  IF p_draft IS NULL THEN
    UPDATE public.puzzle_stats
    SET
      active_draft = NULL,
      updated_at = now()
    WHERE user_id = v_user_id
    RETURNING * INTO v_stats;

    RETURN v_stats;
  END IF;

  IF jsonb_typeof(p_draft) <> 'object'
     OR octet_length(p_draft::text) > 8192 THEN
    RAISE EXCEPTION 'Invalid active_draft payload' USING ERRCODE = '22023';
  END IF;

  v_puzzle_id := btrim(COALESCE(p_draft ->> 'puzzleId', ''));
  v_orientation := COALESCE(p_draft ->> 'orientation', '');
  v_status := COALESCE(p_draft ->> 'status', '');

  IF char_length(v_puzzle_id) < 1 OR char_length(v_puzzle_id) > 64 THEN
    RAISE EXCEPTION 'Invalid draft puzzleId' USING ERRCODE = '22023';
  END IF;
  IF v_orientation NOT IN ('w', 'b') THEN
    RAISE EXCEPTION 'Invalid draft orientation' USING ERRCODE = '22023';
  END IF;
  IF v_status NOT IN ('solving', 'incorrect') THEN
    RAISE EXCEPTION 'Invalid draft status' USING ERRCODE = '22023';
  END IF;

  BEGIN
    v_current_ply := (p_draft ->> 'currentPly')::integer;
    v_wrong_moves := (p_draft ->> 'wrongMoves')::integer;
    v_hints_used := (p_draft ->> 'hintsUsed')::integer;
    v_elapsed_seconds := (p_draft ->> 'elapsedSeconds')::integer;
    v_updated_at := COALESCE(NULLIF(p_draft ->> 'updatedAt', '')::timestamptz, now());
  EXCEPTION
    WHEN invalid_text_representation OR numeric_value_out_of_range OR datetime_field_overflow THEN
      RAISE EXCEPTION 'Invalid draft numeric or timestamp fields' USING ERRCODE = '22023';
  END;

  IF v_current_ply < 0 OR v_current_ply > 200
     OR v_wrong_moves < 0 OR v_wrong_moves > 100
     OR v_hints_used < 0 OR v_hints_used > 3
     OR v_elapsed_seconds < 0 OR v_elapsed_seconds > 86400 THEN
    RAISE EXCEPTION 'Draft metrics out of range' USING ERRCODE = '22023';
  END IF;

  -- Ignore stale draft created before the most recent stats reset
  IF v_stats.last_reset_at IS NOT NULL AND v_updated_at <= v_stats.last_reset_at THEN
    RETURN v_stats;
  END IF;

  -- Preserve a newer active draft already stored by another device
  IF v_stats.active_draft IS NOT NULL THEN
    BEGIN
      v_existing_updated_at := NULLIF(v_stats.active_draft ->> 'updatedAt', '')::timestamptz;
    EXCEPTION
      WHEN OTHERS THEN
        v_existing_updated_at := NULL;
    END;

    IF v_existing_updated_at IS NOT NULL AND v_existing_updated_at > v_updated_at THEN
      RETURN v_stats;
    END IF;
  END IF;

  UPDATE public.puzzle_stats
  SET
    active_draft = p_draft,
    updated_at = now()
  WHERE user_id = v_user_id
  RETURNING * INTO v_stats;

  RETURN v_stats;
END;
$$;

REVOKE ALL ON FUNCTION public.save_active_puzzle_draft(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_active_puzzle_draft(jsonb) TO authenticated;

-- 3. Update record_puzzle_attempt: reject pre-reset offline replays and clear matching/older active_draft atomically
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
  v_effective_completed_at timestamptz;
  v_is_solved boolean;
  v_points integer;
  v_inserted_count integer := 0;
  v_stats public.puzzle_stats;
  v_next_solved_ids text[];
  v_next_streak integer;
  v_next_best integer;
  v_existing_draft_updated_at timestamptz;
  v_next_active_draft jsonb;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  v_clean_attempt_id := btrim(COALESCE(p_client_attempt_id, ''));
  v_clean_puzzle_id := btrim(COALESCE(p_puzzle_id, ''));
  v_clean_title := btrim(regexp_replace(COALESCE(p_puzzle_title, ''), '[[:cntrl:]]', '', 'g'));
  v_effective_completed_at := COALESCE(p_completed_at, now());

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

  -- Cross-device reset guard: ignore stale offline attempts completed at/before last_reset_at
  IF v_stats.last_reset_at IS NOT NULL
     AND v_effective_completed_at <= v_stats.last_reset_at THEN
    RETURN v_stats;
  END IF;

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
    v_effective_completed_at
  )
  ON CONFLICT (user_id, client_attempt_id) DO NOTHING;

  GET DIAGNOSTICS v_inserted_count = ROW_COUNT;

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

  v_next_active_draft := v_stats.active_draft;
  IF v_stats.active_draft IS NOT NULL THEN
    BEGIN
      v_existing_draft_updated_at := NULLIF(v_stats.active_draft ->> 'updatedAt', '')::timestamptz;
    EXCEPTION
      WHEN OTHERS THEN
        v_existing_draft_updated_at := NULL;
    END;

    IF (v_stats.active_draft ->> 'puzzleId') = v_clean_puzzle_id
       OR v_existing_draft_updated_at IS NULL
       OR v_existing_draft_updated_at <= v_effective_completed_at THEN
      v_next_active_draft := NULL;
    END IF;
  END IF;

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
    active_draft = v_next_active_draft,
    updated_at = now()
  WHERE user_id = v_user_id
  RETURNING * INTO v_stats;

  RETURN v_stats;
END;
$$;

REVOKE ALL ON FUNCTION public.record_puzzle_attempt(
  text, text, text, text, integer, text, integer, integer, integer, integer, timestamptz
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_puzzle_attempt(
  text, text, text, text, integer, text, integer, integer, integer, integer, timestamptz
) TO authenticated;

-- 4. Update reset_own_puzzle_stats: clear active_draft and record server last_reset_at = now()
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
    active_draft,
    last_reset_at,
    updated_at
  )
  VALUES (
    v_user_id, 0, 0, 0, 0, 0, 0, 0, 0, '{}'::text[], NULL, now(), now()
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
    active_draft = NULL,
    last_reset_at = now(),
    updated_at = now()
  RETURNING * INTO v_stats;

  RETURN v_stats;
END;
$$;

REVOKE ALL ON FUNCTION public.reset_own_puzzle_stats() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reset_own_puzzle_stats() TO authenticated;
