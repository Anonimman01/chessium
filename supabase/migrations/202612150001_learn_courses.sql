-- Chessium — Shared Learning Courses synced across devices via Supabase
-- 1. `public.learn_courses` (public/anon read for published courses, admin-only CRUD via `public.is_admin()`).

CREATE TABLE IF NOT EXISTS public.learn_courses (
  id text PRIMARY KEY,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'tactics',
  level_label text NOT NULL DEFAULT '',
  is_published boolean NOT NULL DEFAULT true,
  lessons jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT learn_courses_id_chk
    CHECK (id ~ '^[a-zA-Z0-9_-]{3,80}$'),
  CONSTRAINT learn_courses_title_chk
    CHECK (char_length(btrim(title)) BETWEEN 2 AND 160),
  CONSTRAINT learn_courses_description_chk
    CHECK (char_length(description) <= 1000),
  CONSTRAINT learn_courses_category_chk
    CHECK (category IN ('basics', 'tactics', 'openings', 'endgame')),
  CONSTRAINT learn_courses_level_label_chk
    CHECK (char_length(level_label) <= 80),
  CONSTRAINT learn_courses_lessons_arr_chk
    CHECK (
      jsonb_typeof(lessons) = 'array'
      AND octet_length(lessons::text) <= 524288
    )
);

CREATE INDEX IF NOT EXISTS learn_courses_published_updated_idx
  ON public.learn_courses (is_published, updated_at DESC);

CREATE OR REPLACE FUNCTION public.learn_courses_before_update_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'Cannot modify immutable column learn_courses.id'
      USING ERRCODE = '42501';
  END IF;
  IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Cannot modify immutable column learn_courses.created_at'
      USING ERRCODE = '42501';
  END IF;
  NEW.title := btrim(regexp_replace(NEW.title, '[[:cntrl:]]', '', 'g'));
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_learn_courses_before_update_guard ON public.learn_courses;
CREATE TRIGGER trg_learn_courses_before_update_guard
  BEFORE UPDATE ON public.learn_courses
  FOR EACH ROW
  EXECUTE FUNCTION public.learn_courses_before_update_guard();

ALTER TABLE public.learn_courses ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.learn_courses FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.learn_courses TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.learn_courses TO authenticated;

DROP POLICY IF EXISTS learn_courses_select_published_or_admin ON public.learn_courses;
CREATE POLICY learn_courses_select_published_or_admin
  ON public.learn_courses
  FOR SELECT
  TO anon, authenticated
  USING (
    is_published = true
    OR (auth.uid() IS NOT NULL AND public.is_admin())
  );

DROP POLICY IF EXISTS learn_courses_insert_admin ON public.learn_courses;
CREATE POLICY learn_courses_insert_admin
  ON public.learn_courses
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS learn_courses_update_admin ON public.learn_courses;
CREATE POLICY learn_courses_update_admin
  ON public.learn_courses
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS learn_courses_delete_admin ON public.learn_courses;
CREATE POLICY learn_courses_delete_admin
  ON public.learn_courses
  FOR DELETE
  TO authenticated
  USING (public.is_admin());
