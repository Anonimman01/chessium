import type {SupabaseClient} from '@supabase/supabase-js';
import type {DevTeamUpdatePost} from '../../utils/socialStorage';
import {translateAuthError} from './authErrors';
import type {Database, DevTeamUpdateRow} from './database.types';

function mapRowToPost(row: DevTeamUpdateRow): DevTeamUpdatePost {
  return {
    id: row.id,
    body: row.body,
    createdAt: row.created_at,
  };
}

export async function fetchDevTeamUpdates(
  client: SupabaseClient<Database>
): Promise<{ok: true; posts: DevTeamUpdatePost[]} | {ok: false; error: string}> {
  const {data, error} = await client
    .from('devteam_updates')
    .select('*')
    .order('created_at', {ascending: true})
    .limit(100);

  if (error) {
    return {
      ok: false,
      error: translateAuthError(error),
    };
  }

  return {
    ok: true,
    posts: (data ?? []).map(mapRowToPost),
  };
}

export async function publishDevTeamUpdate(
  client: SupabaseClient<Database>,
  body: string,
  authorId: string | null
): Promise<{ok: true; post: DevTeamUpdatePost} | {ok: false; error: string}> {
  const trimmed = body.trim();
  if (!trimmed) {
    return {ok: false, error: 'Введите текст обновления.'};
  }
  if (trimmed.length > 2000) {
    return {ok: false, error: 'Максимум 2000 символов в одном сообщении.'};
  }

  const {data, error} = await client
    .from('devteam_updates')
    .insert({
      body: trimmed,
      author_id: authorId,
    })
    .select('*')
    .single();

  if (error || !data) {
    return {
      ok: false,
      error: translateAuthError(error ?? new Error('Не удалось опубликовать сообщение')),
    };
  }

  return {
    ok: true,
    post: mapRowToPost(data),
  };
}

export async function deleteDevTeamUpdate(
  client: SupabaseClient<Database>,
  id: string
): Promise<{ok: true} | {ok: false; error: string}> {
  const {error} = await client.from('devteam_updates').delete().eq('id', id);

  if (error) {
    return {
      ok: false,
      error: translateAuthError(error),
    };
  }

  return {ok: true};
}
