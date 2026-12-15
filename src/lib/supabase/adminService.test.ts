import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import type {SupabaseClient} from '@supabase/supabase-js';
import type {CustomPuzzleRecord} from '../../chess';
import {
  saveCustomPuzzleToCloud,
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
});
