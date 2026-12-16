import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import type {SupabaseClient} from '@supabase/supabase-js';
import type {CustomPuzzleRecord, LearnCourseRecord} from '../../chess';
import {
  fetchAdminUsersPresence,
  fetchPublishedLearnCourses,
  isMissingAdminPresenceRpcError,
  isMissingLearnCoursesTableError,
  saveCustomPuzzleToCloud,
  saveLearnCourseToCloud,
  translateAdminDbError,
} from './adminService';
import type {Database} from './database.types';

function createCustomPuzzleClientStub(options: {
  onUpsert?: (payload: Record<string, unknown>) => void;
  error?: {code?: string; message?: string; details?: string} | null;
}) {
  return {
    from(table: string) {
      assert.equal(table, 'custom_puzzles');
      return {
        upsert(payload: Record<string, unknown>) {
          options.onUpsert?.(payload);
          return {
            select() {
              return {
                async single() {
                  if (options.error) {
                    return {data: null, error: options.error};
                  }
                  return {
                    data: {
                      ...payload,
                      created_at: '2026-12-13T00:00:00.000Z',
                    },
                    error: null,
                  };
                },
              };
            },
          };
        },
      };
    },
  } as unknown as SupabaseClient<Database>;
}

function createLearnCourseClientStub(options: {
  onUpsert?: (payload: Record<string, unknown>) => void;
  error?: {code?: string; message?: string; details?: string} | null;
}) {
  return {
    from(table: string) {
      assert.equal(table, 'learn_courses');
      return {
        upsert(payload: Record<string, unknown>) {
          options.onUpsert?.(payload);
          return {
            select() {
              return {
                async single() {
                  if (options.error) {
                    return {data: null, error: options.error};
                  }
                  return {
                    data: {
                      ...payload,
                      created_at: '2026-12-15T00:00:00.000Z',
                    },
                    error: null,
                  };
                },
              };
            },
          };
        },
      };
    },
  } as unknown as SupabaseClient<Database>;
}

describe('adminService — custom_puzzles sanitization and DB error translation', () => {
  const validUserId = '11111111-1111-4111-8111-111111111111';

  it('replaces non-UUID createdBy ("admin") with authenticated userId UUID and strips oversized sourcePgn', async () => {
    const capturedPayloads: Record<string, unknown>[] = [];
    const client = createCustomPuzzleClientStub({
      onUpsert: (payload) => {
        capturedPayloads.push(payload);
      },
    });

    const record: CustomPuzzleRecord = {
      id: 'crm-test-123',
      title: 'Тактический удар',
      description: 'Найдите сильнейший ход.',
      fen: '6k1/5ppp/8/8/8/5P2/r5PP/4R1K1 w - - 0 1',
      sideToMove: 'w',
      solutionMoves: ['Re8#'],
      rating: 1200,
      category: 'mate1',
      difficulty: 'easy',
      themes: ['Мат по 8-й'],
      hints: {theme: 'Вертикаль e', piece: 'Ладья'},
      sourcePgn: '1. e4 '.repeat(8000),
      isPublished: true,
      createdBy: 'admin',
      createdAt: '2026-12-13T00:00:00.000Z',
      updatedAt: '2026-12-13T00:00:00.000Z',
    };

    const res = await saveCustomPuzzleToCloud(client, record, validUserId);
    assert.equal(res.ok, true);
    assert.equal(capturedPayloads.length, 1);
    assert.equal(capturedPayloads[0].created_by, validUserId);
    assert.equal(capturedPayloads[0].source_pgn, null);
  });

  it('translates PostgreSQL check constraint and schema errors into clear Russian messages', () => {
    assert.match(
      translateAdminDbError({
        code: '23514',
        message: 'new row for relation "custom_puzzles" violates check constraint "custom_puzzles_source_pgn_chk"',
      }),
      /PGN/
    );
    assert.match(
      translateAdminDbError({
        code: '22P02',
        message: 'invalid input syntax for type uuid: "admin"',
      }),
      /Некорректный формат/
    );
    assert.match(
      translateAdminDbError({
        code: 'PGRST204',
        message: "Could not find the 'source_pgn' column of 'custom_puzzles' in the schema cache",
      }),
      /SQL-миграции/
    );
    assert.match(
      translateAdminDbError({
        code: 'PGRST301',
        status: 401,
        message: 'JWT expired',
      }),
      /Сессия аккаунта истекла/
    );
  });

  it('round-trips alternativeMoves inside hints JSON without extra DB columns', async () => {
    const capturedPayloads: Record<string, unknown>[] = [];
    const client = createCustomPuzzleClientStub({
      onUpsert: (payload) => {
        capturedPayloads.push(payload);
      },
    });

    const record: CustomPuzzleRecord = {
      id: 'crm-alt-1',
      title: 'Мат с альтернативами',
      description: 'Найдите мат.',
      fen: '1k6/3Q4/1K6/8/8/8/8/8 w - - 0 1',
      sideToMove: 'w',
      solutionMoves: ['Qb7#'],
      alternativeMoves: {0: ['Qd8#']},
      rating: 1000,
      category: 'mate1',
      difficulty: 'easy',
      themes: ['Мат'],
      hints: {theme: 'Ограничьте короля', piece: 'Ферзь'},
      sourcePgn: null,
      isPublished: true,
      createdBy: validUserId,
      createdAt: '2026-12-15T00:00:00.000Z',
      updatedAt: '2026-12-15T00:00:00.000Z',
    };

    const res = await saveCustomPuzzleToCloud(client, record, validUserId);
    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal('alternative_moves' in capturedPayloads[0], false);
    assert.deepEqual(
      (capturedPayloads[0].hints as Record<string, unknown>).alternativeMoves,
      {'0': ['Qd8#']}
    );
    assert.deepEqual(res.data.alternativeMoves, {0: ['Qd8#']});
  });

  it('saves learn course to cloud and detects missing learn_courses table error', async () => {
    const captured: Record<string, unknown>[] = [];
    const client = createLearnCourseClientStub({
      onUpsert: (payload) => captured.push(payload),
    });

    const course: LearnCourseRecord = {
      id: 'course_test123',
      title: 'Дебют 4 коней',
      description: 'Основные ходы и идеи',
      category: 'openings',
      levelLabel: 'Начальный',
      isPublished: true,
      lessons: [
        {
          id: 'lesson_1',
          category: 'openings',
          title: 'Первые ходы',
          summary: 'Развитие коней и слонов',
          orientation: 'w',
          steps: [
            {
              id: 'step_1',
              fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
              instruction: 'Займите центр пешкой',
              hintText: 'Сыграйте e4',
              expectedMoves: ['e4'],
              opponentReplySan: 'e5',
              successNote: 'Отлично!',
            },
          ],
        },
      ],
      createdBy: 'admin',
      createdAt: '2026-12-15T00:00:00.000Z',
      updatedAt: '2026-12-15T00:00:00.000Z',
    };

    const res = await saveLearnCourseToCloud(client, course, validUserId);
    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(captured.length, 1);
    assert.equal(captured[0].created_by, validUserId);
    assert.equal(res.data.title, 'Дебют 4 коней');
    assert.equal(res.data.lessons.length, 1);

    const missingErr = {
      code: 'PGRST205',
      message: "Could not find the table 'public.learn_courses' in the schema cache",
    };
    assert.equal(isMissingLearnCoursesTableError(missingErr), true);
    assert.match(translateAdminDbError(missingErr), /202612150001_learn_courses\.sql/);
  });

  it('refreshes expired JWT or falls back to local signOut for public learn_courses queries on 401', async () => {
    let attempts = 0;
    let refreshCalls = 0;
    let signOutCalls = 0;

    const client = {
      auth: {
        async refreshSession() {
          refreshCalls += 1;
          return {data: {session: null}, error: {message: 'Invalid Refresh Token'}};
        },
        async signOut() {
          signOutCalls += 1;
          return {error: null};
        },
      },
      from(table: string) {
        assert.equal(table, 'learn_courses');
        return {
          select() {
            return {
              eq() {
                return {
                  async order() {
                    attempts += 1;
                    if (attempts === 1) {
                      return {
                        data: null,
                        error: {code: 'PGRST301', status: 401, message: 'JWT expired'},
                      };
                    }
                    return {
                      data: [],
                      error: null,
                    };
                  },
                };
              },
            };
          },
        };
      },
    } as unknown as SupabaseClient<Database>;

    const res = await fetchPublishedLearnCourses(client);
    assert.equal(res.ok, true);
    assert.equal(attempts, 2);
    assert.equal(refreshCalls, 1);
    assert.equal(signOutCalls, 1);
  });

  it('fetches admin users presence via RPC and flags missing migration clearly', async () => {
    const okClient = {
      async rpc(fnName: string, args: {p_limit: number; p_offset: number}) {
        assert.equal(fnName, 'get_admin_users_presence');
        assert.equal(args.p_limit, 100);
        return {
          data: [
            {
              id: validUserId,
              username: 'michael',
              display_name: 'Michael',
              avatar_url: null,
              role: 'admin',
              last_seen_at: '2026-12-16T12:00:00.000Z',
              created_at: '2026-12-01T10:00:00.000Z',
              total_count: 1,
            },
          ],
          error: null,
        };
      },
    } as unknown as SupabaseClient<Database>;

    const okRes = await fetchAdminUsersPresence(okClient, 100, 0);
    assert.equal(okRes.ok, true);
    if (!okRes.ok) return;
    assert.equal(okRes.totalCount, 1);
    assert.equal(okRes.data[0].username, 'michael');
    assert.equal(okRes.data[0].role, 'admin');

    const missingRpcClient = {
      async rpc() {
        return {
          data: null,
          error: {
            code: 'PGRST202',
            message: 'Could not find the function public.get_admin_users_presence',
          },
        };
      },
    } as unknown as SupabaseClient<Database>;

    const missingRes = await fetchAdminUsersPresence(missingRpcClient);
    assert.equal(missingRes.ok, false);
    if (missingRes.ok) return;
    assert.equal(missingRes.missingRpc, true);
    assert.equal(
      isMissingAdminPresenceRpcError({
        code: '42883',
        message: 'function public.get_admin_users_presence does not exist',
      }),
      true
    );
  });
});

