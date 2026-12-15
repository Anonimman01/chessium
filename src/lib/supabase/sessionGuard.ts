import type {SupabaseClient} from '@supabase/supabase-js';
import type {Database} from './database.types';

interface SupabaseErrorLike {
  code?: string;
  status?: number;
  message?: string;
}

const inFlightRefreshMap = new WeakMap<
  SupabaseClient<Database>,
  Promise<{refreshed: boolean}>
>();

export function isJwtOrUnauthorizedError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as SupabaseErrorLike;
  const status = err.status;
  const code = (err.code ?? '').toUpperCase();
  const message = (err.message ?? '').toLowerCase();

  return (
    status === 401 ||
    code === 'PGRST301' ||
    code === 'PGRST302' ||
    code === 'PGRST303' ||
    code === 'BAD_JWT' ||
    message.includes('jwt expired') ||
    message.includes('invalid jwt') ||
    message.includes('bad_jwt') ||
    message.includes('no suitable key') ||
    message.includes('invalidjwterror')
  );
}

async function refreshSessionOnce(
  client: SupabaseClient<Database>
): Promise<{refreshed: boolean}> {
  if (!client?.auth || typeof client.auth.refreshSession !== 'function') {
    return {refreshed: false};
  }

  const existing = inFlightRefreshMap.get(client);
  if (existing) {
    return existing;
  }

  const promise = (async () => {
    try {
      const {data, error} = await client.auth.refreshSession();
      if (!error && data?.session) {
        return {refreshed: true};
      }
      return {refreshed: false};
    } catch {
      return {refreshed: false};
    } finally {
      inFlightRefreshMap.delete(client);
    }
  })();

  inFlightRefreshMap.set(client, promise);
  return promise;
}

/**
 * Executes a Supabase PostgREST call and automatically refreshes an expired JWT
 * once if PostgREST responds with 401 / JWT expired. For public-readable tables
 * (`allowAnonFallback: true`), if refresh fails due to a dead local session,
 * clears only the local stale session and retries once as `anon`.
 */
export async function executeWithJwtRetry<T extends {error: unknown}>(
  client: SupabaseClient<Database>,
  runQuery: () => Promise<T>,
  options: {allowAnonFallback?: boolean} = {}
): Promise<T> {
  const firstResult = await runQuery();
  if (!firstResult.error || !isJwtOrUnauthorizedError(firstResult.error)) {
    return firstResult;
  }

  const {refreshed} = await refreshSessionOnce(client);
  if (refreshed) {
    return runQuery();
  }

  if (
    options.allowAnonFallback &&
    client?.auth &&
    typeof client.auth.signOut === 'function'
  ) {
    try {
      await client.auth.signOut({scope: 'local'});
      return runQuery();
    } catch {
      return firstResult;
    }
  }

  return firstResult;
}
