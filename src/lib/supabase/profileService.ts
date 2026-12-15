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
      const {data, error} = await client
        .from('profiles')
        .select('*')
        .eq('id', clean)
        .maybeSingle();
      if (error) {
        return {ok: false, error: translateAuthError(error)};
      }
      profileRow = data ?? null;
    } else {
      const {data: byUsername, error: userErr} = await client
        .from('profiles')
        .select('*')
        .ilike('username', clean)
        .limit(1)
        .maybeSingle();

      if (userErr) {
        return {ok: false, error: translateAuthError(userErr)};
      }
      if (byUsername) {
        profileRow = byUsername;
      } else {
        const {data: byDisplayName, error: nameErr} = await client
          .from('profiles')
          .select('*')
          .ilike('display_name', clean)
          .limit(1)
          .maybeSingle();
        if (nameErr) {
          return {ok: false, error: translateAuthError(nameErr)};
        }
        profileRow = byDisplayName ?? null;
      }
    }

    if (!profileRow) {
      return {ok: true, data: null};
    }

    const ratingStore = createEmptyRatingStore();

    const {data: ratingRows} = await client
      .from('player_ratings')
      .select('*')
      .eq('user_id', profileRow.id);

    if (Array.isArray(ratingRows)) {
      for (const row of ratingRows) {
        ratingStore.profiles[row.pool] = mapPlayerRatingRowToProfile(row);
      }
    }

    const {data: historyRows} = await client
      .from('rating_history')
      .select('*')
      .eq('user_id', profileRow.id)
      .order('played_at', {ascending: false})
      .limit(20);

    if (Array.isArray(historyRows)) {
      ratingStore.history = historyRows.map(mapRatingHistoryRowToEntry);
      ratingStore.processedGameIds = ratingStore.history.map((h) => h.gameId);
    }

    let recentGames: RecentPlayedGameRecord[] = [];
    const {data: recentRows} = await client
      .from('recent_played_games')
      .select('*')
      .eq('user_id', profileRow.id)
      .order('played_at', {ascending: false})
      .limit(15);

    if (Array.isArray(recentRows)) {
      recentGames = pruneExpiredRecentGames(
        recentRows.map(mapRecentPlayedGameRowToRecord)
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
