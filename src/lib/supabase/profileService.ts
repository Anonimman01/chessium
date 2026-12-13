import type {SupabaseClient} from '@supabase/supabase-js';
import type {PlayerProfile, ProfileValidationErrors} from '../../chess';
import {translateAuthError} from './authErrors';
import {validateCloudProfileUpdate} from './authValidation';
import type {Database, ProfileRow} from './database.types';

export interface ProfileServiceUpdateResult {
  ok: boolean;
  profile?: ProfileRow;
  error?: string;
  fieldErrors?: ProfileValidationErrors;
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
