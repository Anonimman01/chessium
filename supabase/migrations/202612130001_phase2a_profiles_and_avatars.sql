-- Chessium — Stage 7, Phase 2A
-- Core Identity Schema: public.profiles, auth.users trigger, RLS, and Storage avatars bucket.

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  username text NOT NULL,
  display_name text NOT NULL,
  bio text NOT NULL DEFAULT '',
  avatar_url text,
  preferences jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_seen_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT profiles_username_format_chk
    CHECK (username ~ '^[a-zA-Z0-9_-]{3,20}$'),
  CONSTRAINT profiles_display_name_length_chk
    CHECK (char_length(btrim(display_name)) BETWEEN 2 AND 32),
  CONSTRAINT profiles_bio_length_chk
    CHECK (char_length(bio) <= 180),
  CONSTRAINT profiles_avatar_url_safe_chk
    CHECK (
      avatar_url IS NULL
      OR avatar_url = 'knight-emblem'
      OR avatar_url ~ '^/assets/chessium/[a-zA-Z0-9._-]+$'
      OR avatar_url ~ '^https://'
    ),
  CONSTRAINT profiles_preferences_object_chk
    CHECK (jsonb_typeof(preferences) = 'object')
);

CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_lower_uidx
  ON public.profiles (lower(username));

CREATE INDEX IF NOT EXISTS profiles_last_seen_idx
  ON public.profiles (last_seen_at DESC)
  WHERE last_seen_at IS NOT NULL;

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

  NEW.username := regexp_replace(btrim(NEW.username), '^@+', '');
  NEW.display_name := btrim(regexp_replace(NEW.display_name, '[[:cntrl:]]', '', 'g'));
  NEW.bio := btrim(COALESCE(NEW.bio, ''));
  NEW.updated_at := now();

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_before_update_guard ON public.profiles;
CREATE TRIGGER trg_profiles_before_update_guard
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.profiles_before_update_guard();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_raw_username text;
  v_raw_display_name text;
  v_raw_avatar_url text;
  v_username text;
  v_display_name text;
  v_avatar_url text;
BEGIN
  v_raw_username := COALESCE(NEW.raw_user_meta_data ->> 'username', '');
  v_username := regexp_replace(btrim(v_raw_username), '^@+', '');

  IF v_username !~ '^[a-zA-Z0-9_-]{3,20}$' THEN
    RAISE EXCEPTION 'Invalid username metadata for new user'
      USING ERRCODE = '22023';
  END IF;

  v_raw_display_name := COALESCE(NEW.raw_user_meta_data ->> 'display_name', '');
  v_display_name := btrim(regexp_replace(v_raw_display_name, '[[:cntrl:]]', '', 'g'));

  IF v_display_name = '' THEN
    v_display_name := v_username;
  END IF;

  IF char_length(v_display_name) < 2 OR char_length(v_display_name) > 32 THEN
    RAISE EXCEPTION 'Invalid display_name metadata for new user'
      USING ERRCODE = '22023';
  END IF;

  v_raw_avatar_url := btrim(COALESCE(NEW.raw_user_meta_data ->> 'avatar_url', ''));
  IF v_raw_avatar_url = 'knight-emblem'
     OR v_raw_avatar_url ~ '^/assets/chessium/[a-zA-Z0-9._-]+$'
     OR v_raw_avatar_url ~ '^https://' THEN
    v_avatar_url := v_raw_avatar_url;
  ELSE
    v_avatar_url := '/assets/chessium/avatar-player.png';
  END IF;

  INSERT INTO public.profiles (
    id,
    username,
    display_name,
    bio,
    avatar_url,
    preferences,
    last_seen_at
  )
  VALUES (
    NEW.id,
    v_username,
    v_display_name,
    '',
    v_avatar_url,
    '{}'::jsonb,
    now()
  );

  RETURN NEW;
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'username_taken'
      USING ERRCODE = '23505';
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.is_username_available(candidate_username text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_cleaned text;
BEGIN
  v_cleaned := regexp_replace(btrim(COALESCE(candidate_username, '')), '^@+', '');
  IF v_cleaned !~ '^[a-zA-Z0-9_-]{3,20}$' THEN
    RETURN false;
  END IF;

  RETURN NOT EXISTS (
    SELECT 1
    FROM public.profiles AS p
    WHERE lower(p.username) = lower(v_cleaned)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.is_username_available(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_username_available(text) TO anon, authenticated;

-- Row Level Security on public.profiles
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.profiles TO authenticated;
GRANT UPDATE (username, display_name, bio, avatar_url, preferences, last_seen_at)
  ON TABLE public.profiles TO authenticated;

DROP POLICY IF EXISTS profiles_select_authenticated ON public.profiles;
DROP POLICY IF EXISTS profiles_select_own ON public.profiles;
CREATE POLICY profiles_select_own
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = id);

DROP POLICY IF EXISTS profiles_insert_deny ON public.profiles;
CREATE POLICY profiles_insert_deny
  ON public.profiles
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (false);

DROP POLICY IF EXISTS profiles_update_own ON public.profiles;
CREATE POLICY profiles_update_own
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = id)
  WITH CHECK ((SELECT auth.uid()) = id);

DROP POLICY IF EXISTS profiles_delete_deny ON public.profiles;
CREATE POLICY profiles_delete_deny
  ON public.profiles
  FOR DELETE
  TO anon, authenticated
  USING (false);

-- Storage bucket for future user avatar uploads
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'avatars',
  'avatars',
  true,
  2097152,
  ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS avatars_public_read ON storage.objects;
CREATE POLICY avatars_public_read
  ON storage.objects
  FOR SELECT
  TO public
  USING (bucket_id = 'avatars');

DROP POLICY IF EXISTS avatars_authenticated_insert_own ON storage.objects;
CREATE POLICY avatars_authenticated_insert_own
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND name ~ ('^' || (SELECT auth.uid())::text || '/avatar\.(png|jpe?g|webp)$')
  );

DROP POLICY IF EXISTS avatars_authenticated_update_own ON storage.objects;
CREATE POLICY avatars_authenticated_update_own
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND name ~ ('^' || (SELECT auth.uid())::text || '/avatar\.(png|jpe?g|webp)$')
  )
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND name ~ ('^' || (SELECT auth.uid())::text || '/avatar\.(png|jpe?g|webp)$')
  );

DROP POLICY IF EXISTS avatars_authenticated_delete_own ON storage.objects;
CREATE POLICY avatars_authenticated_delete_own
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND name ~ ('^' || (SELECT auth.uid())::text || '/avatar\.(png|jpe?g|webp)$')
  );
