import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import type {SupabaseClient} from '@supabase/supabase-js';
import type {Database} from './database.types';
import {
  deleteDevTeamUpdate,
  fetchDevTeamUpdates,
  publishDevTeamUpdate,
} from './devTeamService';

function createMockDevTeamClient(options: {
  isAdmin: boolean;
  rpcError?: {message: string} | null;
  tableMissing?: boolean;
}) {
  let insertCalled = false;
  let deleteCalled = false;
  let insertedPayload: unknown = null;

  const missingError = {
    code: 'PGRST205',
    status: 404,
    message: "Could not find the table 'public.devteam_updates' in the schema cache",
  };

  const client = {
    rpc: async (fnName: string) => {
      assert.equal(fnName, 'is_admin');
      if (options.rpcError) {
        return {data: null, error: options.rpcError};
      }
      return {data: options.isAdmin, error: null};
    },
    from: (table: string) => {
      assert.equal(table, 'devteam_updates');
      return {
        select: () => ({
          order: () => ({
            limit: async () =>
              options.tableMissing
                ? {data: null, error: missingError}
                : {data: [], error: null},
          }),
        }),
        insert: (payload: unknown) => {
          insertCalled = true;
          insertedPayload = payload;
          return {
            select: () => ({
              single: async () =>
                options.tableMissing
                  ? {data: null, error: missingError}
                  : {
                      data: {
                        id: 'post-1',
                        body: (payload as {body: string}).body,
                        author_id: (payload as {author_id: string}).author_id,
                        created_at: '2026-12-13T10:00:00.000Z',
                      },
                      error: null,
                    },
            }),
          };
        },
        delete: () => {
          deleteCalled = true;
          return {
            eq: async () => ({error: options.tableMissing ? missingError : null}),
          };
        },
      };
    },
  } as unknown as SupabaseClient<Database>;

  return {
    client,
    getInsertCalled: () => insertCalled,
    getDeleteCalled: () => deleteCalled,
    getInsertedPayload: () => insertedPayload,
  };
}

describe('devTeamService admin-only enforcement', () => {
  it('returns empty posts with tableMissing flag when devteam_updates is 404 / PGRST205', async () => {
    const mock = createMockDevTeamClient({isAdmin: false, tableMissing: true});
    const res = await fetchDevTeamUpdates(mock.client);
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.deepEqual(res.posts, []);
      assert.equal(res.tableMissing, true);
    }
  });

  it('returns clear migration error when publishing while devteam_updates table is missing', async () => {
    const mock = createMockDevTeamClient({isAdmin: true, tableMissing: true});
    const res = await publishDevTeamUpdate(mock.client, 'Обновление 1.2', 'admin-1');
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.ok(res.error.includes('devteam_updates'));
    }
  });

  it('blocks publishDevTeamUpdate when authorId is missing', async () => {
    const mock = createMockDevTeamClient({isAdmin: true});
    const res = await publishDevTeamUpdate(mock.client, 'Обновление 1.2', null);
    assert.equal(res.ok, false);
    assert.equal(mock.getInsertCalled(), false);
  });

  it('blocks publishDevTeamUpdate when Supabase is_admin() returns false', async () => {
    const mock = createMockDevTeamClient({isAdmin: false});
    const res = await publishDevTeamUpdate(
      mock.client,
      'Попытка обычного пользователя',
      'user-123'
    );
    assert.equal(res.ok, false);
    assert.equal(mock.getInsertCalled(), false);
  });

  it('allows publishDevTeamUpdate when Supabase is_admin() returns true', async () => {
    const mock = createMockDevTeamClient({isAdmin: true});
    const res = await publishDevTeamUpdate(
      mock.client,
      '  Вышло обновление рейтинга  ',
      'admin-uuid-1'
    );
    assert.equal(res.ok, true);
    assert.equal(mock.getInsertCalled(), true);
    assert.deepEqual(mock.getInsertedPayload(), {
      body: 'Вышло обновление рейтинга',
      author_id: 'admin-uuid-1',
    });
    if (res.ok) {
      assert.equal(res.post.body, 'Вышло обновление рейтинга');
    }
  });

  it('blocks deleteDevTeamUpdate when Supabase is_admin() returns false', async () => {
    const mock = createMockDevTeamClient({isAdmin: false});
    const res = await deleteDevTeamUpdate(mock.client, 'post-1');
    assert.equal(res.ok, false);
    assert.equal(mock.getDeleteCalled(), false);
  });

  it('allows deleteDevTeamUpdate when Supabase is_admin() returns true', async () => {
    const mock = createMockDevTeamClient({isAdmin: true});
    const res = await deleteDevTeamUpdate(mock.client, 'post-1');
    assert.equal(res.ok, true);
    assert.equal(mock.getDeleteCalled(), true);
  });
});
