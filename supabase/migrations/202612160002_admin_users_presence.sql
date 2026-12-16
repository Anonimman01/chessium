-- Chessium — Admin CRM Users Online & Last Seen Presence
-- 1. Recreates profiles_last_seen_idx for sorting/filtering users by recent activity.
-- 2. Adds public.touch_user_presence() RPC for lightweight authenticated heartbeat updates.
-- 3. Adds public.get_admin_users_presence(p_limit, p_offset) RPC strictly restricted to admins
--    (bypasses profiles_select_own via SECURITY DEFINER while enforcing public.is_admin()).

CREATE INDEX IF NOT EXISTS profiles_last_seen_idx
  ON public.profiles (last_seen_at DESC NULLS LAST, created_at DESC);

CREATE OR REPLACE FUNCTION public.touch_user_presence()
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
  v_now timestamptz;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Требуется вход в аккаунт' USING ERRCODE = '42501';
  END IF;

  v_now := now();

  UPDATE public.profiles
  SET last_seen_at = v_now
  WHERE id = v_uid;

  RETURN v_now;
END;
$$;

REVOKE ALL ON FUNCTION public.touch_user_presence() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.touch_user_presence() TO authenticated;

CREATE OR REPLACE FUNCTION public.get_admin_users_presence(
  p_limit integer DEFAULT 200,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  id uuid,
  username text,
  display_name text,
  avatar_url text,
  role text,
  last_seen_at timestamptz,
  created_at timestamptz,
  total_count bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Доступ только для администраторов' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    p.id,
    p.username,
    p.display_name,
    p.avatar_url,
    p.role,
    p.last_seen_at,
    p.created_at,
    COUNT(*) OVER() AS total_count
  FROM public.profiles AS p
  ORDER BY p.last_seen_at DESC NULLS LAST, p.created_at DESC, p.id ASC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 200), 1), 500)
  OFFSET GREATEST(COALESCE(p_offset, 0), 0);
END;
$$;

REVOKE ALL ON FUNCTION public.get_admin_users_presence(integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_users_presence(integer, integer) TO authenticated;
