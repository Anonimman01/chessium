-- Chessium — Stage 9: Online Elo Rating System & Global Club Leaderboard
-- 1. `public.player_ratings` (owner-readable only; mutations via SECURITY DEFINER RPC only).
-- 2. `public.rating_history` (owner-readable only; unique per (user_id, game_id)).
-- 3. `public.record_online_rated_game(...)` RPC (server-side Elo math, opponent verification, anti-farming checks).
-- 4. `public.get_global_leaderboard(...)` RPC (safe public projection joining profiles + player_ratings).

CREATE TABLE IF NOT EXISTS public.player_ratings (
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  pool text NOT NULL,
  current_rating integer NOT NULL DEFAULT 1200,
  initial_rating integer NOT NULL DEFAULT 1200,
  peak_rating integer NOT NULL DEFAULT 1200,
  wins integer NOT NULL DEFAULT 0,
  draws integer NOT NULL DEFAULT 0,
  losses integer NOT NULL DEFAULT 0,
  games_played integer NOT NULL DEFAULT 0,
  current_win_streak integer NOT NULL DEFAULT 0,
  best_win_streak integer NOT NULL DEFAULT 0,
  last_updated_at timestamptz,
  PRIMARY KEY (user_id, pool),
  CONSTRAINT player_ratings_pool_chk
    CHECK (pool IN ('bullet', 'blitz', 'rapid', 'classical')),
  CONSTRAINT player_ratings_current_chk
    CHECK (current_rating BETWEEN 100 AND 3500),
  CONSTRAINT player_ratings_initial_chk
    CHECK (initial_rating BETWEEN 100 AND 3500),
  CONSTRAINT player_ratings_peak_chk
    CHECK (peak_rating BETWEEN 100 AND 3500),
  CONSTRAINT player_ratings_wins_chk
    CHECK (wins >= 0),
  CONSTRAINT player_ratings_draws_chk
    CHECK (draws >= 0),
  CONSTRAINT player_ratings_losses_chk
    CHECK (losses >= 0),
  CONSTRAINT player_ratings_games_played_chk
    CHECK (games_played >= 0 AND games_played = wins + draws + losses),
  CONSTRAINT player_ratings_streaks_chk
    CHECK (current_win_streak >= 0 AND best_win_streak >= current_win_streak)
);

CREATE INDEX IF NOT EXISTS player_ratings_leaderboard_idx
  ON public.player_ratings (pool, current_rating DESC, wins DESC, games_played ASC)
  WHERE games_played > 0;

ALTER TABLE public.player_ratings ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.player_ratings FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.player_ratings TO authenticated;

DROP POLICY IF EXISTS player_ratings_select_own ON public.player_ratings;
CREATE POLICY player_ratings_select_own
  ON public.player_ratings
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.rating_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  game_id text NOT NULL,
  pool text NOT NULL,
  played_at timestamptz NOT NULL DEFAULT now(),
  rating_before integer NOT NULL,
  rating_after integer NOT NULL,
  delta integer NOT NULL,
  result text NOT NULL,
  opponent_id text NOT NULL,
  opponent_username text NOT NULL,
  opponent_rating integer NOT NULL,
  CONSTRAINT rating_history_user_game_uniq
    UNIQUE (user_id, game_id),
  CONSTRAINT rating_history_game_id_chk
    CHECK (char_length(btrim(game_id)) BETWEEN 3 AND 120),
  CONSTRAINT rating_history_pool_chk
    CHECK (pool IN ('bullet', 'blitz', 'rapid', 'classical')),
  CONSTRAINT rating_history_ratings_chk
    CHECK (
      rating_before BETWEEN 100 AND 3500
      AND rating_after BETWEEN 100 AND 3500
      AND opponent_rating BETWEEN 100 AND 3500
    ),
  CONSTRAINT rating_history_delta_chk
    CHECK (delta BETWEEN -200 AND 200),
  CONSTRAINT rating_history_result_chk
    CHECK (result IN ('win', 'draw', 'loss')),
  CONSTRAINT rating_history_opponent_id_chk
    CHECK (char_length(btrim(opponent_id)) BETWEEN 1 AND 120),
  CONSTRAINT rating_history_opponent_username_chk
    CHECK (char_length(btrim(opponent_username)) BETWEEN 1 AND 64)
);

CREATE INDEX IF NOT EXISTS rating_history_user_pool_played_idx
  ON public.rating_history (user_id, pool, played_at DESC);

ALTER TABLE public.rating_history ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.rating_history FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.rating_history TO authenticated;

DROP POLICY IF EXISTS rating_history_select_own ON public.rating_history;
CREATE POLICY rating_history_select_own
  ON public.rating_history
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Server-authoritative Elo calculation RPC
CREATE OR REPLACE FUNCTION public.record_online_rated_game(
  p_game_id text,
  p_pool text,
  p_result text,
  p_opponent_id text,
  p_opponent_username text,
  p_opponent_rating integer DEFAULT 1200,
  p_moves_count integer DEFAULT 2,
  p_played_at timestamptz DEFAULT now()
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid;
  v_game_id text;
  v_pool text;
  v_result text;
  v_opp_id_text text;
  v_opp_uuid uuid;
  v_opp_username text;
  v_opp_rating integer;
  v_played_at timestamptz;
  v_profile public.player_ratings;
  v_existing_hist public.rating_history;
  v_hist public.rating_history;
  v_expected double precision;
  v_score double precision;
  v_raw_delta integer;
  v_rating_before integer;
  v_rating_after integer;
  v_actual_delta integer;
  v_next_streak integer;
  v_next_best_streak integer;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Требуется вход в аккаунт' USING ERRCODE = '42501';
  END IF;

  v_game_id := btrim(COALESCE(p_game_id, ''));
  IF char_length(v_game_id) < 3 OR char_length(v_game_id) > 120 THEN
    RAISE EXCEPTION 'Некорректный идентификатор партии' USING ERRCODE = '22023';
  END IF;

  v_pool := btrim(COALESCE(p_pool, ''));
  IF v_pool NOT IN ('bullet', 'blitz', 'rapid', 'classical') THEN
    RAISE EXCEPTION 'Некорректная категория рейтинга' USING ERRCODE = '22023';
  END IF;

  v_result := btrim(COALESCE(p_result, ''));
  IF v_result NOT IN ('win', 'draw', 'loss') THEN
    RAISE EXCEPTION 'Некорректный результат партии' USING ERRCODE = '22023';
  END IF;

  IF COALESCE(p_moves_count, 0) < 2 THEN
    RAISE EXCEPTION 'Недостаточно ходов для начисления рейтинга' USING ERRCODE = '22023';
  END IF;

  v_opp_id_text := btrim(COALESCE(p_opponent_id, ''));
  IF v_opp_id_text !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN
    RAISE EXCEPTION 'Рейтинг начисляется только в партиях против зарегистрированного игрока'
      USING ERRCODE = '22023';
  END IF;

  v_opp_uuid := v_opp_id_text::uuid;
  IF v_opp_uuid = v_user_id THEN
    RAISE EXCEPTION 'Нельзя начислять рейтинг за партию с самим собой'
      USING ERRCODE = '22023';
  END IF;

  SELECT COALESCE(NULLIF(btrim(p.display_name), ''), p.username)
  INTO v_opp_username
  FROM public.profiles p
  WHERE p.id = v_opp_uuid;

  IF v_opp_username IS NULL THEN
    RAISE EXCEPTION 'Профиль соперника не найден' USING ERRCODE = '22023';
  END IF;

  v_opp_username := left(
    COALESCE(
      NULLIF(btrim(regexp_replace(COALESCE(p_opponent_username, ''), '[[:cntrl:]]', '', 'g')), ''),
      v_opp_username
    ),
    64
  );
  v_played_at := COALESCE(p_played_at, now());

  -- Ensure caller row exists and lock it for update to serialize concurrent Elo updates
  INSERT INTO public.player_ratings (user_id, pool)
  VALUES (v_user_id, v_pool)
  ON CONFLICT (user_id, pool) DO NOTHING;

  SELECT * INTO v_profile
  FROM public.player_ratings
  WHERE user_id = v_user_id
    AND pool = v_pool
  FOR UPDATE;

  -- Idempotency check: return existing entry if already recorded
  SELECT * INTO v_existing_hist
  FROM public.rating_history
  WHERE user_id = v_user_id
    AND game_id = v_game_id;

  IF v_existing_hist.id IS NOT NULL THEN
    RETURN jsonb_build_object(
      'profile', to_jsonb(v_profile),
      'history_entry', to_jsonb(v_existing_hist),
      'already_recorded', true
    );
  END IF;

  -- Resolve authoritative opponent pre-game rating from DB (never trust arbitrary client value)
  SELECT rh.rating_before INTO v_opp_rating
  FROM public.rating_history rh
  WHERE rh.user_id = v_opp_uuid
    AND rh.game_id = v_game_id;

  IF v_opp_rating IS NULL THEN
    SELECT pr.current_rating INTO v_opp_rating
    FROM public.player_ratings pr
    WHERE pr.user_id = v_opp_uuid
      AND pr.pool = v_pool;
  END IF;

  v_opp_rating := COALESCE(v_opp_rating, 1200);
  v_rating_before := v_profile.current_rating;

  -- Standard Elo formula (K = 32)
  v_expected := 1.0 / (1.0 + power(10.0, (v_opp_rating - v_rating_before)::double precision / 400.0));
  v_score := CASE v_result WHEN 'win' THEN 1.0 WHEN 'draw' THEN 0.5 ELSE 0.0 END;
  v_raw_delta := round(32.0 * (v_score - v_expected))::integer;

  v_rating_after := GREATEST(100, LEAST(3500, v_rating_before + v_raw_delta));
  v_actual_delta := v_rating_after - v_rating_before;

  v_next_streak := CASE WHEN v_result = 'win' THEN v_profile.current_win_streak + 1 ELSE 0 END;
  v_next_best_streak := GREATEST(v_profile.best_win_streak, v_next_streak);

  UPDATE public.player_ratings
  SET
    current_rating = v_rating_after,
    peak_rating = CASE
      WHEN v_profile.games_played = 0 THEN GREATEST(v_profile.initial_rating, v_rating_after)
      ELSE GREATEST(v_profile.peak_rating, v_rating_after)
    END,
    wins = v_profile.wins + CASE WHEN v_result = 'win' THEN 1 ELSE 0 END,
    draws = v_profile.draws + CASE WHEN v_result = 'draw' THEN 1 ELSE 0 END,
    losses = v_profile.losses + CASE WHEN v_result = 'loss' THEN 1 ELSE 0 END,
    games_played = v_profile.games_played + 1,
    current_win_streak = v_next_streak,
    best_win_streak = v_next_best_streak,
    last_updated_at = v_played_at
  WHERE user_id = v_user_id
    AND pool = v_pool
  RETURNING * INTO v_profile;

  INSERT INTO public.rating_history (
    user_id,
    game_id,
    pool,
    played_at,
    rating_before,
    rating_after,
    delta,
    result,
    opponent_id,
    opponent_username,
    opponent_rating
  )
  VALUES (
    v_user_id,
    v_game_id,
    v_pool,
    v_played_at,
    v_rating_before,
    v_rating_after,
    v_actual_delta,
    v_result,
    v_opp_id_text,
    v_opp_username,
    v_opp_rating
  )
  RETURNING * INTO v_hist;

  RETURN jsonb_build_object(
    'profile', to_jsonb(v_profile),
    'history_entry', to_jsonb(v_hist),
    'already_recorded', false
  );
END;
$$;

REVOKE ALL ON FUNCTION public.record_online_rated_game(text, text, text, text, text, integer, integer, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_online_rated_game(text, text, text, text, text, integer, integer, timestamptz) TO authenticated;

-- Public global leaderboard RPC (exposes only safe public player display fields)
CREATE OR REPLACE FUNCTION public.get_global_leaderboard(
  p_pool text,
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  player_id uuid,
  username text,
  display_name text,
  avatar_url text,
  pool text,
  current_rating integer,
  peak_rating integer,
  wins integer,
  draws integer,
  losses integer,
  games_played integer,
  total_count bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    pr.user_id AS player_id,
    p.username,
    p.display_name,
    p.avatar_url,
    pr.pool,
    pr.current_rating,
    pr.peak_rating,
    pr.wins,
    pr.draws,
    pr.losses,
    pr.games_played,
    COUNT(*) OVER() AS total_count
  FROM public.player_ratings pr
  JOIN public.profiles p ON p.id = pr.user_id
  WHERE pr.pool = btrim(COALESCE(p_pool, ''))
    AND pr.pool IN ('bullet', 'blitz', 'rapid', 'classical')
    AND pr.games_played > 0
  ORDER BY pr.current_rating DESC, pr.wins DESC, pr.games_played ASC, pr.user_id ASC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 100)
  OFFSET GREATEST(COALESCE(p_offset, 0), 0);
$$;

REVOKE ALL ON FUNCTION public.get_global_leaderboard(text, integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_global_leaderboard(text, integer, integer) TO anon, authenticated;
