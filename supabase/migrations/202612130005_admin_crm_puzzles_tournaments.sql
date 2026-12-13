-- Chessium — Stage 8: Admin RBAC, Custom PGN Puzzles, and Shared Admin-Only Tournaments
-- 1. Add immutable-to-client `role` column ('user' | 'admin') on `public.profiles` + `public.is_admin()`.
-- 2. Create `public.custom_puzzles` (public/authenticated read for published, admin-only CRUD).
-- 3. Create `public.tournaments` (public/authenticated read, admin-only CRUD, player self-join/leave RPCs).

-- 1. Admin Role on public.profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'user';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'profiles_role_chk'
      AND conrelid = 'public.profiles'::regclass
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_role_chk
      CHECK (role IN ('user', 'admin'));
  END IF;
END;
$$;

-- Prevent authenticated API users from escalating `profiles.role` even if privileges change
CREATE OR REPLACE FUNCTION public.profiles_before_update_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'Cannot modify immutable column profiles.id'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Cannot modify immutable column profiles.created_at'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role THEN
    IF auth.uid() IS NOT NULL AND current_setting('role', true) NOT IN ('postgres', 'service_role') THEN
      RAISE EXCEPTION 'Cannot modify protected column profiles.role'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  NEW.username := regexp_replace(btrim(NEW.username), '^@+', '');
  NEW.display_name := btrim(regexp_replace(NEW.display_name, '[[:cntrl:]]', '', 'g'));
  NEW.bio := btrim(COALESCE(NEW.bio, ''));
  NEW.updated_at := now();

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'admin'
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- 2. Custom Puzzles created via Admin CRM
CREATE TABLE IF NOT EXISTS public.custom_puzzles (
  id text PRIMARY KEY,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  fen text NOT NULL,
  side_to_move text NOT NULL,
  solution_moves text[] NOT NULL,
  rating integer NOT NULL DEFAULT 1400,
  category text NOT NULL DEFAULT 'tactics',
  difficulty text NOT NULL DEFAULT 'medium',
  themes text[] NOT NULL DEFAULT '{}'::text[],
  hints jsonb NOT NULL DEFAULT '{}'::jsonb,
  source_pgn text,
  is_published boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT custom_puzzles_id_chk
    CHECK (id ~ '^[a-zA-Z0-9_-]{3,64}$'),
  CONSTRAINT custom_puzzles_title_chk
    CHECK (char_length(btrim(title)) BETWEEN 2 AND 160),
  CONSTRAINT custom_puzzles_description_chk
    CHECK (char_length(description) <= 500),
  CONSTRAINT custom_puzzles_fen_chk
    CHECK (char_length(btrim(fen)) BETWEEN 12 AND 160),
  CONSTRAINT custom_puzzles_side_chk
    CHECK (side_to_move IN ('w', 'b')),
  CONSTRAINT custom_puzzles_solution_chk
    CHECK (
      cardinality(solution_moves) BETWEEN 1 AND 21
      AND (cardinality(solution_moves) % 2) = 1
    ),
  CONSTRAINT custom_puzzles_rating_chk
    CHECK (rating BETWEEN 100 AND 3500),
  CONSTRAINT custom_puzzles_category_chk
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
  CONSTRAINT custom_puzzles_difficulty_chk
    CHECK (difficulty IN ('beginner', 'easy', 'medium', 'hard', 'expert')),
  CONSTRAINT custom_puzzles_hints_obj_chk
    CHECK (
      jsonb_typeof(hints) = 'object'
      AND octet_length(hints::text) <= 4096
    ),
  CONSTRAINT custom_puzzles_source_pgn_chk
    CHECK (source_pgn IS NULL OR char_length(source_pgn) <= 32768)
);

CREATE INDEX IF NOT EXISTS custom_puzzles_published_created_idx
  ON public.custom_puzzles (is_published, created_at DESC);

CREATE OR REPLACE FUNCTION public.custom_puzzles_before_update_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'Cannot modify immutable column custom_puzzles.id'
      USING ERRCODE = '42501';
  END IF;
  IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Cannot modify immutable column custom_puzzles.created_at'
      USING ERRCODE = '42501';
  END IF;
  NEW.title := btrim(regexp_replace(NEW.title, '[[:cntrl:]]', '', 'g'));
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_custom_puzzles_before_update_guard ON public.custom_puzzles;
CREATE TRIGGER trg_custom_puzzles_before_update_guard
  BEFORE UPDATE ON public.custom_puzzles
  FOR EACH ROW
  EXECUTE FUNCTION public.custom_puzzles_before_update_guard();

ALTER TABLE public.custom_puzzles ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.custom_puzzles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.custom_puzzles TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.custom_puzzles TO authenticated;

DROP POLICY IF EXISTS custom_puzzles_select_published_or_admin ON public.custom_puzzles;
CREATE POLICY custom_puzzles_select_published_or_admin
  ON public.custom_puzzles
  FOR SELECT
  TO anon, authenticated
  USING (is_published = true OR public.is_admin());

DROP POLICY IF EXISTS custom_puzzles_insert_admin ON public.custom_puzzles;
CREATE POLICY custom_puzzles_insert_admin
  ON public.custom_puzzles
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS custom_puzzles_update_admin ON public.custom_puzzles;
CREATE POLICY custom_puzzles_update_admin
  ON public.custom_puzzles
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS custom_puzzles_delete_admin ON public.custom_puzzles;
CREATE POLICY custom_puzzles_delete_admin
  ON public.custom_puzzles
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- 3. Shared Admin-Managed Tournaments
CREATE TABLE IF NOT EXISTS public.tournaments (
  id text PRIMARY KEY,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  format text NOT NULL,
  time_control jsonb NOT NULL,
  max_participants integer NOT NULL DEFAULT 16,
  allow_registration boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'registration',
  participants jsonb NOT NULL DEFAULT '[]'::jsonb,
  rounds jsonb NOT NULL DEFAULT '[]'::jsonb,
  standings jsonb NOT NULL DEFAULT '[]'::jsonb,
  result jsonb,
  created_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT tournaments_id_chk
    CHECK (id ~ '^[a-zA-Z0-9_-]{3,64}$'),
  CONSTRAINT tournaments_name_chk
    CHECK (char_length(btrim(name)) BETWEEN 3 AND 48),
  CONSTRAINT tournaments_description_chk
    CHECK (char_length(description) <= 240),
  CONSTRAINT tournaments_format_chk
    CHECK (format IN ('round_robin', 'single_elimination')),
  CONSTRAINT tournaments_max_participants_chk
    CHECK (max_participants BETWEEN 2 AND 32),
  CONSTRAINT tournaments_status_chk
    CHECK (status IN ('upcoming', 'registration', 'in_progress', 'completed', 'cancelled')),
  CONSTRAINT tournaments_time_control_obj_chk
    CHECK (jsonb_typeof(time_control) = 'object'),
  CONSTRAINT tournaments_participants_arr_chk
    CHECK (jsonb_typeof(participants) = 'array'),
  CONSTRAINT tournaments_rounds_arr_chk
    CHECK (jsonb_typeof(rounds) = 'array'),
  CONSTRAINT tournaments_standings_arr_chk
    CHECK (jsonb_typeof(standings) = 'array')
);

CREATE INDEX IF NOT EXISTS tournaments_created_idx
  ON public.tournaments (created_at DESC);

CREATE OR REPLACE FUNCTION public.tournaments_before_update_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'Cannot modify immutable column tournaments.id'
      USING ERRCODE = '42501';
  END IF;
  IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Cannot modify immutable column tournaments.created_at'
      USING ERRCODE = '42501';
  END IF;
  NEW.name := btrim(regexp_replace(NEW.name, '[[:cntrl:]]', '', 'g'));
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_tournaments_before_update_guard ON public.tournaments;
CREATE TRIGGER trg_tournaments_before_update_guard
  BEFORE UPDATE ON public.tournaments
  FOR EACH ROW
  EXECUTE FUNCTION public.tournaments_before_update_guard();

ALTER TABLE public.tournaments ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.tournaments FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.tournaments TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.tournaments TO authenticated;

DROP POLICY IF EXISTS tournaments_select_all ON public.tournaments;
CREATE POLICY tournaments_select_all
  ON public.tournaments
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS tournaments_insert_admin ON public.tournaments;
CREATE POLICY tournaments_insert_admin
  ON public.tournaments
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS tournaments_update_admin ON public.tournaments;
CREATE POLICY tournaments_update_admin
  ON public.tournaments
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS tournaments_delete_admin ON public.tournaments;
CREATE POLICY tournaments_delete_admin
  ON public.tournaments
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- 4. Safe Self-Registration RPCs for Regular Authenticated Users
CREATE OR REPLACE FUNCTION public.join_tournament(p_tournament_id text)
RETURNS public.tournaments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid;
  v_profile public.profiles;
  v_tournament public.tournaments;
  v_participants jsonb;
  v_count integer;
  v_already boolean;
  v_entry jsonb;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Требуется вход в аккаунт' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_profile
  FROM public.profiles
  WHERE id = v_user_id;

  IF v_profile.id IS NULL THEN
    RAISE EXCEPTION 'Профиль пользователя не найден' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_tournament
  FROM public.tournaments
  WHERE id = btrim(COALESCE(p_tournament_id, ''))
  FOR UPDATE;

  IF v_tournament.id IS NULL THEN
    RAISE EXCEPTION 'Турнир не найден' USING ERRCODE = 'P0002';
  END IF;

  IF v_tournament.status <> 'registration' OR NOT v_tournament.allow_registration THEN
    RAISE EXCEPTION 'Регистрация в этот турнир закрыта' USING ERRCODE = '22023';
  END IF;

  v_participants := COALESCE(v_tournament.participants, '[]'::jsonb);

  SELECT EXISTS (
    SELECT 1
    FROM jsonb_array_elements(v_participants) AS elem
    WHERE elem ->> 'id' = v_user_id::text
  ) INTO v_already;

  IF v_already THEN
    RETURN v_tournament;
  END IF;

  v_count := jsonb_array_length(v_participants);
  IF v_count >= v_tournament.max_participants THEN
    RAISE EXCEPTION 'Достигнут лимит участников турнира' USING ERRCODE = '22023';
  END IF;

  v_entry := jsonb_build_object(
    'id', v_user_id::text,
    'username', v_profile.username,
    'displayName', v_profile.display_name,
    'avatarUrl', COALESCE(v_profile.avatar_url, '/assets/chessium/avatar-player.png'),
    'joinedAt', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'seed', v_count + 1
  );

  UPDATE public.tournaments
  SET participants = v_participants || jsonb_build_array(v_entry),
      updated_at = now()
  WHERE id = v_tournament.id
  RETURNING * INTO v_tournament;

  RETURN v_tournament;
END;
$$;

REVOKE ALL ON FUNCTION public.join_tournament(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.join_tournament(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.leave_tournament(p_tournament_id text)
RETURNS public.tournaments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid;
  v_tournament public.tournaments;
  v_filtered jsonb;
  v_reseeded jsonb := '[]'::jsonb;
  v_item jsonb;
  v_idx integer := 0;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Требуется вход в аккаунт' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_tournament
  FROM public.tournaments
  WHERE id = btrim(COALESCE(p_tournament_id, ''))
  FOR UPDATE;

  IF v_tournament.id IS NULL THEN
    RAISE EXCEPTION 'Турнир не найден' USING ERRCODE = 'P0002';
  END IF;

  IF v_tournament.status NOT IN ('registration', 'upcoming') THEN
    RAISE EXCEPTION 'Нельзя отменить регистрацию после старта турнира' USING ERRCODE = '22023';
  END IF;

  SELECT COALESCE(jsonb_agg(elem), '[]'::jsonb)
  INTO v_filtered
  FROM jsonb_array_elements(COALESCE(v_tournament.participants, '[]'::jsonb)) AS elem
  WHERE elem ->> 'id' <> v_user_id::text;

  FOR v_item IN SELECT value FROM jsonb_array_elements(v_filtered)
  LOOP
    v_idx := v_idx + 1;
    v_reseeded := v_reseeded || jsonb_build_array(
      jsonb_set(v_item, '{seed}', to_jsonb(v_idx))
    );
  END LOOP;

  UPDATE public.tournaments
  SET participants = v_reseeded,
      updated_at = now()
  WHERE id = v_tournament.id
  RETURNING * INTO v_tournament;

  RETURN v_tournament;
END;
$$;

REVOKE ALL ON FUNCTION public.leave_tournament(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.leave_tournament(text) TO authenticated;
