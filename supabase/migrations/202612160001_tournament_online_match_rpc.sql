-- Chessium — Online Tournament Match Result RPC
-- Allows either an admin OR one of the two participants of a tournament match
-- to record the completed online match result (and advances Single Elimination / Round Robin standings).

CREATE OR REPLACE FUNCTION public.record_tournament_match_result(
  p_tournament_id text,
  p_match_id text,
  p_result text,
  p_pgn text DEFAULT NULL
)
RETURNS public.tournaments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid;
  v_is_admin boolean;
  v_tournament public.tournaments;
  v_rounds jsonb;
  v_participants jsonb;
  v_round_idx integer;
  v_match_idx integer;
  v_round jsonb;
  v_match jsonb;
  v_found_round_idx integer := -1;
  v_found_match_idx integer := -1;
  v_found_match jsonb;
  v_white_id text;
  v_black_id text;
  v_is_bye boolean;
  v_existing_result text;
  v_winner_id text;
  v_now_iso text;
  v_next_match_id text;
  v_next_slot text;
  v_next_slot_key text;
  v_final_round jsonb;
  v_final_match jsonb;
  v_final_winner_id text;
  v_champion_name text;
  v_completed boolean := false;
  v_standings jsonb := '[]'::jsonb;
  v_all_finished boolean := true;
  v_top_row jsonb;
  v_second_row jsonb;
  v_top_winner_id text := NULL;
  v_top_winner_name text := NULL;
  v_result_obj jsonb := NULL;
  v_safe_pgn text;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Требуется вход в аккаунт' USING ERRCODE = '42501';
  END IF;

  IF p_result NOT IN ('white_win', 'black_win', 'draw') THEN
    RAISE EXCEPTION 'Некорректный результат матча' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_tournament
  FROM public.tournaments
  WHERE id = btrim(COALESCE(p_tournament_id, ''))
  FOR UPDATE;

  IF v_tournament.id IS NULL THEN
    RAISE EXCEPTION 'Турнир не найден' USING ERRCODE = 'P0002';
  END IF;

  v_rounds := COALESCE(v_tournament.rounds, '[]'::jsonb);
  v_participants := COALESCE(v_tournament.participants, '[]'::jsonb);

  -- Locate target match inside rounds
  FOR v_round_idx IN 0 .. jsonb_array_length(v_rounds) - 1 LOOP
    v_round := v_rounds -> v_round_idx;
    FOR v_match_idx IN 0 .. jsonb_array_length(COALESCE(v_round -> 'matches', '[]'::jsonb)) - 1 LOOP
      v_match := v_round -> 'matches' -> v_match_idx;
      IF (v_match ->> 'id') = btrim(COALESCE(p_match_id, '')) THEN
        v_found_round_idx := v_round_idx;
        v_found_match_idx := v_match_idx;
        v_found_match := v_match;
        EXIT;
      END IF;
    END LOOP;
    EXIT WHEN v_found_round_idx >= 0;
  END LOOP;

  IF v_found_match IS NULL THEN
    RAISE EXCEPTION 'Матч не найден' USING ERRCODE = 'P0002';
  END IF;

  v_white_id := NULLIF(v_found_match ->> 'whiteId', '');
  v_black_id := NULLIF(v_found_match ->> 'blackId', '');
  v_is_bye := COALESCE((v_found_match ->> 'isBye')::boolean, false);
  v_existing_result := NULLIF(v_found_match ->> 'result', '');

  v_is_admin := public.is_admin();
  IF NOT v_is_admin AND v_user_id::text IS DISTINCT FROM v_white_id AND v_user_id::text IS DISTINCT FROM v_black_id THEN
    RAISE EXCEPTION 'Только участники этого матча или организатор могут зафиксировать результат'
      USING ERRCODE = '42501';
  END IF;

  -- Idempotent return if both players submitted the exact same result simultaneously
  IF v_existing_result = p_result THEN
    RETURN v_tournament;
  END IF;

  IF v_tournament.status <> 'in_progress' THEN
    RAISE EXCEPTION 'Нельзя записать результат: турнир не активен' USING ERRCODE = '22023';
  END IF;

  IF v_tournament.format = 'single_elimination' AND p_result = 'draw' THEN
    RAISE EXCEPTION 'В системе на выбывание должен быть определён победитель матча'
      USING ERRCODE = '22023';
  END IF;

  IF v_is_bye THEN
    RAISE EXCEPTION 'Нельзя изменить результат автоматического прохода (BYE)'
      USING ERRCODE = '22023';
  END IF;

  IF v_white_id IS NULL OR v_black_id IS NULL THEN
    RAISE EXCEPTION 'Оба участника матча ещё не определены' USING ERRCODE = '22023';
  END IF;

  IF v_existing_result IS NOT NULL THEN
    RAISE EXCEPTION 'Результат этого матча уже зафиксирован' USING ERRCODE = '22023';
  END IF;

  v_now_iso := to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  v_winner_id := CASE p_result
    WHEN 'white_win' THEN v_white_id
    WHEN 'black_win' THEN v_black_id
    ELSE NULL
  END;

  v_safe_pgn := CASE
    WHEN p_pgn IS NULL OR btrim(p_pgn) = '' THEN NULL
    ELSE left(btrim(p_pgn), 16384)
  END;

  v_found_match := jsonb_set(v_found_match, '{result}', to_jsonb(p_result), true);
  v_found_match := jsonb_set(
    v_found_match,
    '{winnerId}',
    COALESCE(to_jsonb(v_winner_id), 'null'::jsonb),
    true
  );
  v_found_match := jsonb_set(
    v_found_match,
    '{pgn}',
    COALESCE(to_jsonb(v_safe_pgn), 'null'::jsonb),
    true
  );
  v_found_match := jsonb_set(v_found_match, '{playedAt}', to_jsonb(v_now_iso), true);

  v_rounds := jsonb_set(
    v_rounds,
    ARRAY[v_found_round_idx::text, 'matches', v_found_match_idx::text],
    v_found_match,
    true
  );

  IF v_tournament.format = 'single_elimination' THEN
    v_next_match_id := NULLIF(v_found_match ->> 'nextMatchId', '');
    v_next_slot := NULLIF(v_found_match ->> 'nextMatchSlot', '');

    IF v_next_match_id IS NOT NULL AND v_next_slot IN ('white', 'black') AND v_winner_id IS NOT NULL THEN
      v_next_slot_key := CASE WHEN v_next_slot = 'white' THEN 'whiteId' ELSE 'blackId' END;
      FOR v_round_idx IN 0 .. jsonb_array_length(v_rounds) - 1 LOOP
        v_round := v_rounds -> v_round_idx;
        FOR v_match_idx IN 0 .. jsonb_array_length(COALESCE(v_round -> 'matches', '[]'::jsonb)) - 1 LOOP
          v_match := v_round -> 'matches' -> v_match_idx;
          IF (v_match ->> 'id') = v_next_match_id THEN
            v_match := jsonb_set(v_match, ARRAY[v_next_slot_key], to_jsonb(v_winner_id), true);
            v_rounds := jsonb_set(
              v_rounds,
              ARRAY[v_round_idx::text, 'matches', v_match_idx::text],
              v_match,
              true
            );
            EXIT;
          END IF;
        END LOOP;
      END LOOP;
    END IF;

    v_final_round := v_rounds -> (jsonb_array_length(v_rounds) - 1);
    v_final_match := v_final_round -> 'matches' -> 0;
    v_final_winner_id := NULLIF(v_final_match ->> 'winnerId', '');
    v_completed := v_final_winner_id IS NOT NULL;

    IF v_completed THEN
      SELECT p ->> 'displayName'
      INTO v_champion_name
      FROM jsonb_array_elements(v_participants) AS p
      WHERE (p ->> 'id') = v_final_winner_id
      LIMIT 1;

      v_result_obj := jsonb_build_object(
        'championId', v_final_winner_id,
        'championName', v_champion_name,
        'completedAt', v_now_iso
      );
    END IF;

    UPDATE public.tournaments
    SET rounds = v_rounds,
        status = CASE WHEN v_completed THEN 'completed' ELSE 'in_progress' END,
        completed_at = CASE WHEN v_completed THEN now() ELSE NULL END,
        result = v_result_obj,
        updated_at = now()
    WHERE id = v_tournament.id
    RETURNING * INTO v_tournament;

    RETURN v_tournament;
  END IF;

  -- Round Robin: recompute standings and check completion
  WITH participant_rows AS (
    SELECT
      p ->> 'id' AS pid,
      COALESCE(p ->> 'displayName', 'Игрок') AS display_name,
      COALESCE(p ->> 'username', 'player') AS username,
      COALESCE(p ->> 'avatarUrl', '') AS avatar_url
    FROM jsonb_array_elements(v_participants) AS p
  ),
  match_rows AS (
    SELECT
      m ->> 'whiteId' AS white_id,
      m ->> 'blackId' AS black_id,
      m ->> 'result' AS res,
      COALESCE((m ->> 'isBye')::boolean, false) AS is_bye
    FROM jsonb_array_elements(v_rounds) AS r,
         jsonb_array_elements(COALESCE(r -> 'matches', '[]'::jsonb)) AS m
  ),
  agg AS (
    SELECT
      pr.pid,
      pr.display_name,
      pr.username,
      pr.avatar_url,
      COALESCE(SUM(
        CASE
          WHEN mr.is_bye OR mr.res IS NULL THEN 0
          WHEN mr.white_id = pr.pid AND mr.res = 'white_win' THEN 1
          WHEN mr.black_id = pr.pid AND mr.res = 'black_win' THEN 1
          WHEN (mr.white_id = pr.pid OR mr.black_id = pr.pid) AND mr.res = 'draw' THEN 0.5
          ELSE 0
        END
      ), 0)::numeric AS points,
      COALESCE(SUM(
        CASE
          WHEN NOT mr.is_bye AND (
            (mr.white_id = pr.pid AND mr.res = 'white_win') OR
            (mr.black_id = pr.pid AND mr.res = 'black_win')
          ) THEN 1 ELSE 0
        END
      ), 0)::integer AS wins,
      COALESCE(SUM(
        CASE
          WHEN NOT mr.is_bye AND mr.res = 'draw' AND (mr.white_id = pr.pid OR mr.black_id = pr.pid)
          THEN 1 ELSE 0
        END
      ), 0)::integer AS draws,
      COALESCE(SUM(
        CASE
          WHEN NOT mr.is_bye AND (
            (mr.white_id = pr.pid AND mr.res = 'black_win') OR
            (mr.black_id = pr.pid AND mr.res = 'white_win')
          ) THEN 1 ELSE 0
        END
      ), 0)::integer AS losses,
      COALESCE(SUM(
        CASE
          WHEN NOT mr.is_bye AND mr.res IS NOT NULL AND (mr.white_id = pr.pid OR mr.black_id = pr.pid)
          THEN 1 ELSE 0
        END
      ), 0)::integer AS games_played
    FROM participant_rows pr
    LEFT JOIN match_rows mr
      ON mr.white_id = pr.pid OR mr.black_id = pr.pid
    GROUP BY pr.pid, pr.display_name, pr.username, pr.avatar_url
  ),
  ranked AS (
    SELECT
      dense_rank() OVER (ORDER BY points DESC, wins DESC, losses ASC) AS dense_rk,
      row_number() OVER (ORDER BY points DESC, wins DESC, losses ASC, display_name ASC) AS rn,
      *
    FROM agg
  ),
  final_ranked AS (
    SELECT
      min(rn) OVER (PARTITION BY points, wins, losses) AS rank_num,
      *
    FROM ranked
  )
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'rank', rank_num,
        'participantId', pid,
        'displayName', display_name,
        'username', username,
        'avatarUrl', avatar_url,
        'points', points,
        'wins', wins,
        'draws', draws,
        'losses', losses,
        'gamesPlayed', games_played
      )
      ORDER BY rn ASC
    ),
    '[]'::jsonb
  )
  INTO v_standings
  FROM final_ranked;

  SELECT NOT EXISTS (
    SELECT 1
    FROM jsonb_array_elements(v_rounds) AS r,
         jsonb_array_elements(COALESCE(r -> 'matches', '[]'::jsonb)) AS m
    WHERE NOT COALESCE((m ->> 'isBye')::boolean, false)
      AND NULLIF(m ->> 'result', '') IS NULL
  ) INTO v_all_finished;

  IF v_all_finished THEN
    v_top_row := v_standings -> 0;
    v_second_row := v_standings -> 1;
    IF v_top_row IS NOT NULL AND (
      v_second_row IS NULL OR
      (v_second_row ->> 'points')::numeric <> (v_top_row ->> 'points')::numeric OR
      (v_second_row ->> 'wins')::integer <> (v_top_row ->> 'wins')::integer OR
      (v_second_row ->> 'losses')::integer <> (v_top_row ->> 'losses')::integer
    ) THEN
      v_top_winner_id := v_top_row ->> 'participantId';
      v_top_winner_name := v_top_row ->> 'displayName';
    END IF;

    v_result_obj := jsonb_build_object(
      'championId', v_top_winner_id,
      'championName', v_top_winner_name,
      'completedAt', v_now_iso
    );
  END IF;

  UPDATE public.tournaments
  SET rounds = v_rounds,
      standings = v_standings,
      status = CASE WHEN v_all_finished THEN 'completed' ELSE 'in_progress' END,
      completed_at = CASE WHEN v_all_finished THEN now() ELSE NULL END,
      result = v_result_obj,
      updated_at = now()
  WHERE id = v_tournament.id
  RETURNING * INTO v_tournament;

  RETURN v_tournament;
END;
$$;

REVOKE ALL ON FUNCTION public.record_tournament_match_result(text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_tournament_match_result(text, text, text, text) TO authenticated;
