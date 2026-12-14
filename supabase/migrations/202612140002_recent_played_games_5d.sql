-- Chessium — Recent Played Games (5-Day Replay Window)
-- Stores completed online game PGNs for in-profile replay strictly within the last 5 days.
-- Games played more than 5 days ago (e.g. 7 days ago) are blocked by PostgreSQL RLS and pruned automatically.

CREATE TABLE IF NOT EXISTS public.recent_played_games (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  game_id text NOT NULL,
  pool text NOT NULL,
  player_color text NOT NULL,
  result text NOT NULL,
  result_reason text,
  opponent_id text,
  opponent_username text NOT NULL,
  opponent_rating integer,
  white_username text NOT NULL,
  black_username text NOT NULL,
  white_rating integer,
  black_rating integer,
  time_control text NOT NULL,
  moves_count integer NOT NULL DEFAULT 0,
  initial_fen text NOT NULL,
  pgn text NOT NULL,
  played_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT recent_played_games_game_id_chk
    CHECK (char_length(btrim(game_id)) BETWEEN 3 AND 120),
  CONSTRAINT recent_played_games_pool_chk
    CHECK (pool IN ('bullet', 'blitz', 'rapid', 'classical')),
  CONSTRAINT recent_played_games_color_chk
    CHECK (player_color IN ('w', 'b')),
  CONSTRAINT recent_played_games_result_chk
    CHECK (result IN ('win', 'draw', 'loss')),
  CONSTRAINT recent_played_games_reason_chk
    CHECK (result_reason IS NULL OR char_length(result_reason) <= 64),
  CONSTRAINT recent_played_games_opponent_username_chk
    CHECK (char_length(btrim(opponent_username)) BETWEEN 1 AND 64),
  CONSTRAINT recent_played_games_player_names_chk
    CHECK (
      char_length(btrim(white_username)) BETWEEN 1 AND 64
      AND char_length(btrim(black_username)) BETWEEN 1 AND 64
    ),
  CONSTRAINT recent_played_games_time_control_chk
    CHECK (char_length(btrim(time_control)) BETWEEN 1 AND 64),
  CONSTRAINT recent_played_games_moves_count_chk
    CHECK (moves_count BETWEEN 0 AND 1000),
  CONSTRAINT recent_played_games_initial_fen_chk
    CHECK (char_length(btrim(initial_fen)) BETWEEN 12 AND 160),
  CONSTRAINT recent_played_games_pgn_size_chk
    CHECK (char_length(btrim(pgn)) >= 1 AND octet_length(pgn) <= 32768)
);

CREATE UNIQUE INDEX IF NOT EXISTS recent_played_games_user_game_uidx
  ON public.recent_played_games (user_id, game_id);

CREATE INDEX IF NOT EXISTS recent_played_games_user_played_idx
  ON public.recent_played_games (user_id, played_at DESC);

CREATE OR REPLACE FUNCTION public.recent_played_games_prune_expired()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  DELETE FROM public.recent_played_games
  WHERE user_id = NEW.user_id
    AND played_at < (now() - interval '5 days');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_recent_played_games_prune_expired ON public.recent_played_games;
CREATE TRIGGER trg_recent_played_games_prune_expired
  AFTER INSERT ON public.recent_played_games
  FOR EACH ROW
  EXECUTE FUNCTION public.recent_played_games_prune_expired();

ALTER TABLE public.recent_played_games ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.recent_played_games FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.recent_played_games TO authenticated;

DROP POLICY IF EXISTS recent_played_games_select_own_5d ON public.recent_played_games;
CREATE POLICY recent_played_games_select_own_5d
  ON public.recent_played_games
  FOR SELECT
  TO authenticated
  USING (
    (SELECT auth.uid()) = user_id
    AND played_at >= (now() - interval '5 days')
  );

DROP POLICY IF EXISTS recent_played_games_insert_own_5d ON public.recent_played_games;
CREATE POLICY recent_played_games_insert_own_5d
  ON public.recent_played_games
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND played_at >= (now() - interval '5 days')
  );

DROP POLICY IF EXISTS recent_played_games_update_own_5d ON public.recent_played_games;
CREATE POLICY recent_played_games_update_own_5d
  ON public.recent_played_games
  FOR UPDATE
  TO authenticated
  USING (
    (SELECT auth.uid()) = user_id
    AND played_at >= (now() - interval '5 days')
  )
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND played_at >= (now() - interval '5 days')
  );

DROP POLICY IF EXISTS recent_played_games_delete_own ON public.recent_played_games;
CREATE POLICY recent_played_games_delete_own
  ON public.recent_played_games
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);
