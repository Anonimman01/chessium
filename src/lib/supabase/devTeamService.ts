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

function isMissingDevTeamTableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as {code?: unknown; status?: unknown; message?: unknown};
  const code = typeof err.code === 'string' ? err.code.toUpperCase() : '';
  const status = typeof err.status === 'number' ? err.status : undefined;
  const msg = typeof err.message === 'string' ? err.message.toLowerCase() : '';

  return (
    status === 404 ||
    code === 'PGRST205' ||
    code === '42P01' ||
    msg.includes('could not find the table') ||
    msg.includes('schema cache') ||
    (msg.includes('devteam_updates') && msg.includes('does not exist'))
  );
}

export type FetchDevTeamUpdatesResult =
  | {ok: true; posts: DevTeamUpdatePost[]; tableMissing?: boolean}
  | {ok: false; error: string};

export async function fetchDevTeamUpdates(
  client: SupabaseClient<Database>
): Promise<FetchDevTeamUpdatesResult> {
  const {data, error} = await client
    .from('devteam_updates')
    .select('*')
    .order('created_at', {ascending: true})
    .limit(100);

  if (error) {
    if (isMissingDevTeamTableError(error)) {
      return {
        ok: true,
        posts: [],
        tableMissing: true,
      };
    }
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

async function verifySupabaseAdmin(
  client: SupabaseClient<Database>
): Promise<{ok: true} | {ok: false; error: string}> {
  const {data: isAdminUser, error} = await client.rpc('is_admin');
  if (error) {
    return {
      ok: false,
      error: translateAuthError(error),
    };
  }
  if (isAdminUser !== true) {
    return {
      ok: false,
      error: 'Писать в канал DevTeam могут только пользователи с ролью admin в Supabase.',
    };
  }
  return {ok: true};
}

export async function publishDevTeamUpdate(
  client: SupabaseClient<Database>,
  body: string,
  authorId: string | null
): Promise<{ok: true; post: DevTeamUpdatePost} | {ok: false; error: string}> {
  if (!authorId) {
    return {
      ok: false,
      error: 'Писать в канал DevTeam могут только авторизованные администраторы Supabase.',
    };
  }

  const trimmed = body.trim();
  if (!trimmed) {
    return {ok: false, error: 'Введите текст обновления.'};
  }
  if (trimmed.length > 2000) {
    return {ok: false, error: 'Максимум 2000 символов в одном сообщении.'};
  }

  const adminCheck = await verifySupabaseAdmin(client);
  if (!adminCheck.ok) {
    return adminCheck;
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
    if (isMissingDevTeamTableError(error)) {
      return {
        ok: false,
        error:
          'Таблица devteam_updates ещё не создана в Supabase. Выполните SQL-миграцию в Supabase SQL Editor.',
      };
    }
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
  const adminCheck = await verifySupabaseAdmin(client);
  if (!adminCheck.ok) {
    return adminCheck;
  }

  const {error} = await client.from('devteam_updates').delete().eq('id', id);

  if (error) {
    if (isMissingDevTeamTableError(error)) {
      return {
        ok: false,
        error:
          'Таблица devteam_updates ещё не создана в Supabase. Выполните SQL-миграцию в Supabase SQL Editor.',
      };
    }
    return {
      ok: false,
      error: translateAuthError(error),
    };
  }

  return {ok: true};
}
