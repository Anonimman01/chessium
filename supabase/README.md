# Chessium — Supabase Backend Setup (Stage 7, Phases 2A & 2B)

## 1. Environment Variables

Create a local `.env` file in the repository root based on `.env.example`:

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
```

Security rules:
- Only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are exposed to the Vite client bundle.
- Never place `SUPABASE_SERVICE_ROLE_KEY` or `sb_secret_*` keys in `.env`, `VITE_*` variables, or frontend source files.
- `.env` is gitignored and must not be committed.
- If these variables are absent, Chessium continues operating in local browser-only mode (`isSupabaseConfigured === false`).

## 2. Applying Database Migrations

Apply migrations sequentially via `supabase db push` or the Supabase Dashboard SQL Editor:

1. `supabase/migrations/202612130001_phase2a_profiles_and_avatars.sql` (Phase 2A)
2. `supabase/migrations/202612130002_phase2b_sync_tables_and_rls.sql` (Phase 2B)
3. `supabase/migrations/202612130003_stage7_security_hardening.sql`
4. `supabase/migrations/202612130004_puzzle_draft_and_reset_guard.sql`
5. `supabase/migrations/202612130005_admin_crm_puzzles_tournaments.sql`
6. `supabase/migrations/202612130006_online_ratings_and_leaderboard.sql`
7. `supabase/migrations/202612130007_devteam_updates.sql`
8. `supabase/migrations/202612130008_devteam_admin_strict.sql`
9. `supabase/migrations/202612140001_supabase_linter_fixes.sql` (Database Linter performance & security fixes)
10. `supabase/migrations/202612140002_recent_played_games_5d.sql` (5-day recent played game replays & RLS)

### Phase 2A (`202612130001_phase2a_profiles_and_avatars.sql`)
1. **`public.profiles` table** (1:1 with `auth.users.id ON DELETE CASCADE`):
   - Columns: `id`, `username`, `display_name`, `bio`, `avatar_url`, `preferences`, `last_seen_at`, `created_at`, `updated_at`.
   - Case-insensitive unique index on `lower(username)`.
   - Validation `CHECK` constraints matching frontend rules (`username` `^[a-zA-Z0-9_-]{3,20}$`, trimmed `display_name` 2..32 chars, `bio` <= 180 chars, safe `avatar_url` schemes, JSON object `preferences`).
2. **Immutable column & timestamp guard (`public.profiles_before_update_guard`)**:
   - Rejects updates to `id` or `created_at` and automatically refreshes `updated_at = now()`.
3. **Automatic profile creation trigger (`public.handle_new_user`)**:
   - Executes `AFTER INSERT ON auth.users` with `SECURITY DEFINER` and `SET search_path = ''`.
   - Validates `username` and `display_name` from `raw_user_meta_data` and initializes default `bio = ''`, safe `avatar_url`, `preferences = '{}'`, `last_seen_at = now()`.
   - **Atomic failure semantics**: Invalid/colliding `username` metadata raises an explicit exception (`22023` / `23505`), rolling back `auth.users` insertion atomically.
4. **Username pre-check RPC (`public.is_username_available`)**:
   - Checks username availability without opening `SELECT` on `public.profiles` to `anon`.
5. **Row Level Security (RLS) on `public.profiles`**:
   - `SELECT`: Owner-only for `authenticated` users (`(SELECT auth.uid()) = id`); `anon` and other users cannot read `public.profiles`.
   - `INSERT` / `DELETE`: Denied from client.
   - `UPDATE`: Authenticated users can update only their own row (`(SELECT auth.uid()) = id`), with column grants excluding `id` and `created_at`.
6. **Storage `avatars` bucket**:
   - Public read bucket with 2 MiB file size limit (`image/png`, `image/jpeg`, `image/webp`); authenticated writes restricted to `{auth.uid()}/avatar.{ext}`.

### Phase 2B (`202612130002_phase2b_sync_tables_and_rls.sql`)
1. **Preferences size guard on `public.profiles`**:
   - `profiles_preferences_size_chk`: bounds `preferences` JSONB payload to `<= 16384` bytes; frontend merges Chessium settings keys without discarding unrelated keys.
2. **`public.saved_analyses` table**:
   - Columns: `id`, `user_id`, `client_sync_id`, `title`, `moves_count`, `opening_name`, `result`, `game_data`, `analysis_data`, `created_at`, `updated_at`.
   - Unique index on `(user_id, client_sync_id)` for idempotent upserts; index on `(user_id, updated_at DESC)`.
   - Size & structure `CHECK` constraints (`game_data` <= 32 KiB, `analysis_data` <= 512 KiB, `moves_count` 0..2000).
   - `BEFORE UPDATE` trigger protecting immutable `id`, `user_id`, and `created_at`.
   - Owner-only RLS (`SELECT`, `INSERT`, `UPDATE`, `DELETE` for `authenticated` where `(SELECT auth.uid()) = user_id`).
   - Temporary active sessions (`chessium:analysis:last-session:v1`) stay local-only; only explicitly saved analyses are synced.
3. **`public.puzzle_attempts` & `public.puzzle_stats` tables**:
   - `puzzle_attempts` records per-attempt telemetry (`client_attempt_id`, `puzzle_id`, `outcome`, `attempts_count`, `wrong_moves_count`, `hints_used`, `time_spent_seconds`, `points_awarded`, `completed_at`) with unique index on `(user_id, client_attempt_id)`.
   - `puzzle_stats` stores aggregate solved count, `solved_ids`, streaks, hints, and `session_points` per `user_id`.
   - Both tables allow owner `SELECT` only via RLS; direct client `INSERT`/`UPDATE`/`DELETE` is denied.
4. **Transactional Puzzle RPCs (`SECURITY DEFINER`, `SET search_path = ''`, granted to `authenticated`)**:
   - `public.record_puzzle_attempt(...)`: validates bounds, computes `points_awarded` server-side using Chessium's scoring formula, deduplicates by `(user_id, client_attempt_id)`, and atomically updates `puzzle_stats`.
   - `public.migrate_local_puzzle_stats(...)`: safely migrates local puzzle history and stats with deduplication across retries.
   - `public.reset_own_puzzle_stats()`: clears the caller's own `puzzle_attempts` and resets `puzzle_stats`.

## 3. Offline Queues & Local-to-Cloud Migration

- Offline queues (`chessium.sync_preferences_meta.v1`, `chessium.sync_analyses_queue.v1`, `chessium.sync_puzzles_queue.v1`) store pending user-scoped updates when offline and flush on sign-in or `online` recovery without overwriting guest `localStorage` data (`chessium.puzzles_stats.v1`, `chessium:analysis:saved-list:v1`).
- Before local-to-cloud migration executes, Chessium stores a full snapshot backup in `chessium.migration_backup.v1`, preserves original local browser keys, tracks per-account state in `chessium.migration_state.v1`, and prevents automatic claiming of one guest dataset by a second account.

## 4. Manual Supabase Dashboard Configuration

Complete these steps in the Supabase Dashboard for your project:

1. **Authentication -> Providers -> Email**:
   - Ensure Email provider is enabled.
   - Choose whether email confirmation is required (Chessium handles both immediate-session signup and confirmation-required notices cleanly).
2. **Authentication -> URL Configuration**:
   - Set **Site URL** to your deployed or local app origin (for local dev: `http://localhost:3000`).
   - Add **Redirect URLs**:
     - `http://localhost:3000/reset-password`
     - `https://<your-production-domain>/reset-password`
3. **Authentication -> Email Templates (recommended)**:
   - Verify Reset Password emails route to `{{ .RedirectTo }}` (Chessium passes `${window.location.origin}/reset-password` in `resetPasswordForEmail`).
