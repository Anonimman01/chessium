import {createClient, type SupabaseClient} from '@supabase/supabase-js';
import type {Database} from './database.types';

export function validateSupabaseConfig(
  rawUrl: string | undefined,
  rawAnonKey: string | undefined
):
  | {ok: true; url: string; anonKey: string}
  | {ok: false; reason: string} {
  const url = (rawUrl ?? '').trim();
  const anonKey = (rawAnonKey ?? '').trim();

  if (!url || !anonKey) {
    return {
      ok: false,
      reason:
        'Переменные окружения VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY не заданы.',
    };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    return {
      ok: false,
      reason: 'Некорректный формат VITE_SUPABASE_URL.',
    };
  }

  const isLocalHost =
    parsedUrl.hostname === 'localhost' || parsedUrl.hostname === '127.0.0.1';
  if (
    parsedUrl.protocol !== 'https:' &&
    !(parsedUrl.protocol === 'http:' && isLocalHost)
  ) {
    return {
      ok: false,
      reason: 'VITE_SUPABASE_URL должен использовать протокол HTTPS.',
    };
  }

  if (anonKey.startsWith('sb_secret_')) {
    return {
      ok: false,
      reason: 'В клиентском коде запрещено использовать secret/service_role ключ.',
    };
  }

  return {ok: true, url: parsedUrl.origin, anonKey};
}

const supabaseUrl =
  typeof import.meta !== 'undefined' && import.meta.env
    ? import.meta.env.VITE_SUPABASE_URL
    : undefined;
const supabaseAnonKey =
  typeof import.meta !== 'undefined' && import.meta.env
    ? import.meta.env.VITE_SUPABASE_ANON_KEY
    : undefined;
const isDevMode =
  typeof import.meta !== 'undefined' && import.meta.env
    ? Boolean(import.meta.env.DEV)
    : false;

const configResult = validateSupabaseConfig(supabaseUrl, supabaseAnonKey);

if (!configResult.ok && isDevMode) {
  console.error(
    `[Chessium Supabase] ${configResult.reason} Добавьте их в файл .env по шаблону .env.example для активации аккаунтов.`
  );
}

export const isSupabaseConfigured: boolean = configResult.ok;
export const supabaseConfigError: string | null = configResult.ok
  ? null
  : configResult.reason;

let singletonClient: SupabaseClient<Database> | null = null;

function getOrCreateClient(): SupabaseClient<Database> | null {
  if (!configResult.ok) return null;
  if (!singletonClient) {
    singletonClient = createClient<Database>(
      configResult.url,
      configResult.anonKey,
      {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          storageKey: 'chessium.supabase.auth.token',
        },
      }
    );
  }
  return singletonClient;
}

export const supabase: SupabaseClient<Database> | null = getOrCreateClient();

export function requireSupabaseClient(): SupabaseClient<Database> {
  if (!supabase) {
    throw new Error(
      supabaseConfigError ??
        'Сервис аккаунтов не настроен. Проверьте переменные окружения.'
    );
  }
  return supabase;
}
