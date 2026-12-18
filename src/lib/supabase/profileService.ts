import type {SupabaseClient} from '@supabase/supabase-js';
import {
  PlayerProfile,
  ProfileValidationErrors,
  RatingStoreState,
  RecentPlayedGameRecord,
  createEmptyRatingStore,
  pruneExpiredRecentGames,
} from '../../chess';
import {translateAuthError} from './authErrors';
import {mapProfileRowToPlayerProfile, validateCloudProfileUpdate} from './authValidation';
import type {Database, ProfileRow} from './database.types';
import {
  isValidUuid,
  mapPlayerRatingRowToProfile,
  mapRatingHistoryRowToEntry,
} from './ratingService';
import {mapRecentPlayedGameRowToRecord} from './recentGamesService';
import {executeWithJwtRetry} from './sessionGuard';

export interface ProfileServiceUpdateResult {
  ok: boolean;
  profile?: ProfileRow;
  error?: string;
  fieldErrors?: ProfileValidationErrors;
}

export interface PublicPlayerProfileData {
  playerId: string;
  profile: PlayerProfile;
  lastSeenAt: string | null;
  ratingStore: RatingStoreState;
  recentGames: RecentPlayedGameRecord[];
}

export async function fetchCloudProfile(
  client: SupabaseClient<Database>,
  userId: string
): Promise<{ok: true; profile: ProfileRow | null} | {ok: false; error: string}> {
  try {
    const {data, error} = await client
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      return {ok: false, error: translateAuthError(error)};
    }
    return {ok: true, profile: data ?? null};
  } catch (err) {
    return {ok: false, error: translateAuthError(err)};
  }
}

const PUBLIC_PROFILE_TIMEOUT_MS = 5500;

async function withProfileTimeout<T>(promise: PromiseLike<T>, ms = PUBLIC_PROFILE_TIMEOUT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error('Превышено время ожидания загрузки профиля.'));
    }, ms);
  });
  try {
    return await Promise.race([Promise.resolve(promise), timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function fetchPublicPlayerProfile(
  client: SupabaseClient<Database>,
  identifier: string
): Promise<
  | {ok: true; data: PublicPlayerProfileData | null}
  | {ok: false; error: string}
> {
  const clean = identifier.trim().replace(/^@/, '');
  if (!clean) {
    return {ok: true, data: null};
  }

  try {
    let profileRow: ProfileRow | null = null;

    if (isValidUuid(clean)) {
      const {data, error} = await withProfileTimeout(
        client
          .from('profiles')
          .select('*')
          .eq('id', clean)
          .maybeSingle()
      );
      if (error) {
        return {ok: false, error: translateAuthError(error)};
      }
      profileRow = data ?? null;
    } else {
      const [byUsernameRes, byDisplayNameRes] = await withProfileTimeout(
        Promise.all([
          client
            .from('profiles')
            .select('*')
            .ilike('username', clean)
            .limit(1)
            .maybeSingle(),
          client
            .from('profiles')
            .select('*')
            .ilike('display_name', clean)
            .limit(1)
            .maybeSingle(),
        ])
      );

      if (byUsernameRes.error && byDisplayNameRes.error) {
        return {ok: false, error: translateAuthError(byUsernameRes.error)};
      }
      profileRow = byUsernameRes.data ?? byDisplayNameRes.data ?? null;
    }

    if (!profileRow) {
      return {ok: true, data: null};
    }

    const ratingStore = createEmptyRatingStore();

    const [ratingsRes, historyRes, recentRes] = await withProfileTimeout(
      Promise.all([
        client
          .from('player_ratings')
          .select('*')
          .eq('user_id', profileRow.id),
        client
          .from('rating_history')
          .select('*')
          .eq('user_id', profileRow.id)
          .order('played_at', {ascending: false})
          .limit(20),
        client
          .from('recent_played_games')
          .select('*')
          .eq('user_id', profileRow.id)
          .order('played_at', {ascending: false})
          .limit(15),
      ])
    );

    if (Array.isArray(ratingsRes.data)) {
      for (const row of ratingsRes.data) {
        ratingStore.profiles[row.pool] = mapPlayerRatingRowToProfile(row);
      }
    }

    if (Array.isArray(historyRes.data)) {
      ratingStore.history = historyRes.data.map(mapRatingHistoryRowToEntry);
      ratingStore.processedGameIds = ratingStore.history.map((h) => h.gameId);
    }

    let recentGames: RecentPlayedGameRecord[] = [];
    if (Array.isArray(recentRes.data)) {
      recentGames = pruneExpiredRecentGames(
        recentRes.data.map(mapRecentPlayedGameRowToRecord)
      );
    }

    return {
      ok: true,
      data: {
        playerId: profileRow.id,
        profile: mapProfileRowToPlayerProfile(profileRow),
        lastSeenAt: profileRow.last_seen_at ?? null,
        ratingStore,
        recentGames,
      },
    };
  } catch (err) {
    return {ok: false, error: translateAuthError(err)};
  }
}

export async function updateCloudProfile(
  client: SupabaseClient<Database>,
  userId: string,
  input: Pick<PlayerProfile, 'username' | 'displayName' | 'bio' | 'avatarUrl'>
): Promise<ProfileServiceUpdateResult> {
  const validation = validateCloudProfileUpdate({
    displayName: input.displayName,
    username: input.username,
    bio: input.bio,
    avatarUrl: input.avatarUrl,
  });

  if (!validation.ok) {
    return {
      ok: false,
      fieldErrors: validation.errors,
      error: 'Проверьте правильность заполнения полей профиля.',
    };
  }

  try {
    const {data, error} = await client
      .from('profiles')
      .update({
        username: validation.normalized.username,
        display_name: validation.normalized.displayName,
        bio: validation.normalized.bio,
        avatar_url: validation.normalized.avatarUrl,
      })
      .eq('id', userId)
      .select('*')
      .single();

    if (error) {
      const translated = translateAuthError(error);
      const isUsernameErr =
        error.code === '23505' ||
        error.message.toLowerCase().includes('username');
      return {
        ok: false,
        error: translated,
        fieldErrors: isUsernameErr ? {username: translated} : undefined,
      };
    }

    return {ok: true, profile: data};
  } catch (err) {
    return {ok: false, error: translateAuthError(err)};
  }
}

export const ONLINE_PRESENCE_CHANNEL = 'chessium:online-presence';

let touchPresenceRpcRetryAfterMs = 0;

function isMissingTouchPresenceRpcError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as {code?: string; message?: string};
  const code = (err.code ?? '').toUpperCase();
  const message = (err.message ?? '').toLowerCase();
  return (
    code === '42883' ||
    code === 'PGRST202' ||
    message.includes('could not find the function') ||
    (message.includes('touch_user_presence') && message.includes('does not exist'))
  );
}

export async function touchCloudUserPresence(
  client: SupabaseClient<Database>,
  userId: string
): Promise<{ok: boolean; lastSeenAt?: string}> {
  if (!isValidUuid(userId)) {
    return {ok: false};
  }

  try {
    if (Date.now() >= touchPresenceRpcRetryAfterMs) {
      const rpcRes = await executeWithJwtRetry(client, async () =>
        await client.rpc('touch_user_presence')
      );

      if (!rpcRes.error) {
        touchPresenceRpcRetryAfterMs = 0;
        return {
          ok: true,
          lastSeenAt:
            typeof rpcRes.data === 'string' && rpcRes.data
              ? rpcRes.data
              : new Date().toISOString(),
        };
      }

      if (!isMissingTouchPresenceRpcError(rpcRes.error)) {
        return {ok: false};
      }

      touchPresenceRpcRetryAfterMs = Date.now() + 5 * 60 * 1000;
    }

    const nowIso = new Date().toISOString();
    const updateRes = await executeWithJwtRetry(client, async () =>
      await client
        .from('profiles')
        .update({last_seen_at: nowIso})
        .eq('id', userId)
    );

    return updateRes.error ? {ok: false} : {ok: true, lastSeenAt: nowIso};
  } catch {
    return {ok: false};
  }
}

export interface CloudPlayerSearchHit {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  lastSeenAt: string | null;
}

function escapeIlikePattern(raw: string): string {
  return raw.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

export async function searchPublicProfiles(
  client: SupabaseClient<Database>,
  query: string,
  limit = 12
): Promise<{ok: true; players: CloudPlayerSearchHit[]} | {ok: false; error: string}> {
  const clean = query.trim().replace(/^@+/, '');
  if (clean.length < 2) {
    return {ok: true, players: []};
  }

  const pattern = `%${escapeIlikePattern(clean)}%`;
  const boundedLimit = Math.max(1, Math.min(25, Math.floor(limit)));

  try {
    const [byUsername, byDisplayName] = await withProfileTimeout(
      Promise.all([
        client
          .from('profiles')
          .select('id, username, display_name, avatar_url, last_seen_at')
          .ilike('username', pattern)
          .order('last_seen_at', {ascending: false, nullsFirst: false})
          .limit(boundedLimit),
        client
          .from('profiles')
          .select('id, username, display_name, avatar_url, last_seen_at')
          .ilike('display_name', pattern)
          .order('last_seen_at', {ascending: false, nullsFirst: false})
          .limit(boundedLimit),
      ])
    );

    if (byUsername.error && byDisplayName.error) {
      return {ok: false, error: translateAuthError(byUsername.error)};
    }

    const merged = new Map<string, CloudPlayerSearchHit>();
    const rows = [
      ...(Array.isArray(byUsername.data) ? byUsername.data : []),
      ...(Array.isArray(byDisplayName.data) ? byDisplayName.data : []),
    ];

    for (const row of rows) {
      if (!row?.id || merged.has(row.id)) continue;
      merged.set(row.id, {
        id: row.id,
        username: row.username,
        displayName: row.display_name || row.username,
        avatarUrl: row.avatar_url || '/assets/chessium/avatar-player.png',
        lastSeenAt: row.last_seen_at ?? null,
      });
      if (merged.size >= boundedLimit) break;
    }

    return {ok: true, players: Array.from(merged.values())};
  } catch (err) {
    return {ok: false, error: translateAuthError(err)};
  }
}



