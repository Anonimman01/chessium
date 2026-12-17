-- Chessium — OAuth (Google) profile creation support in handle_new_user()
-- Preserves strict username checks for email signups while auto-generating a valid unique
-- username/display_name/avatar_url for OAuth providers like Google.

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_has_explicit_username boolean;
  v_raw_username text;
  v_raw_display_name text;
  v_raw_avatar_url text;
  v_base_username text;
  v_username text;
  v_display_name text;
  v_avatar_url text;
  v_attempt integer := 0;
  v_suffix text;
BEGIN
  v_raw_username := COALESCE(NEW.raw_user_meta_data ->> 'username', '');
  v_has_explicit_username := btrim(v_raw_username) <> '';

  IF v_has_explicit_username THEN
    v_username := regexp_replace(btrim(v_raw_username), '^@+', '');
    IF v_username !~ '^[a-zA-Z0-9_-]{3,20}$' THEN
      RAISE EXCEPTION 'Invalid username metadata for new user'
        USING ERRCODE = '22023';
    END IF;
  ELSE
    -- OAuth user (e.g. Google): derive a safe, unique username from email or user id
    v_base_username := regexp_replace(
      lower(split_part(COALESCE(NEW.email, ''), '@', 1)),
      '[^a-z0-9_-]+',
      '_',
      'g'
    );
    v_base_username := regexp_replace(v_base_username, '^[_-]+|[_-]+$', '', 'g');
    IF char_length(v_base_username) < 3 THEN
      v_base_username := 'player';
    END IF;
    v_base_username := left(v_base_username, 14);

    v_username := v_base_username;
    WHILE EXISTS (
      SELECT 1 FROM public.profiles AS p WHERE lower(p.username) = lower(v_username)
    ) LOOP
      v_attempt := v_attempt + 1;
      IF v_attempt = 1 THEN
        v_suffix := substr(replace(NEW.id::text, '-', ''), 1, 4);
      ELSE
        v_suffix := lpad((floor(random() * 9000 + 1000))::int::text, 4, '0');
      END IF;
      v_username := left(v_base_username, 15) || '_' || v_suffix;
      EXIT WHEN v_attempt >= 12;
    END LOOP;
  END IF;

  v_raw_display_name := COALESCE(
    NULLIF(btrim(NEW.raw_user_meta_data ->> 'display_name'), ''),
    NULLIF(btrim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    NULLIF(btrim(NEW.raw_user_meta_data ->> 'name'), ''),
    NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
    v_username
  );
  v_display_name := btrim(regexp_replace(v_raw_display_name, '[[:cntrl:]]', '', 'g'));
  v_display_name := left(v_display_name, 32);

  IF char_length(v_display_name) < 2 THEN
    v_display_name := v_username;
  END IF;

  v_raw_avatar_url := btrim(COALESCE(
    NULLIF(NEW.raw_user_meta_data ->> 'avatar_url', ''),
    NULLIF(NEW.raw_user_meta_data ->> 'picture', ''),
    ''
  ));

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
