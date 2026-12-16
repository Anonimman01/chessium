import type {SupabaseClient} from '@supabase/supabase-js';
import {
  CustomPuzzleRecord,
  LearnCategoryId,
  LearnCourseRecord,
  MAX_CUSTOM_PUZZLE_DESCRIPTION_LENGTH,
  MAX_CUSTOM_PUZZLE_FEN_LENGTH,
  MAX_CUSTOM_PUZZLE_HINTS_BYTES,
  MAX_CUSTOM_PUZZLE_SOLUTION_PLIES,
  PuzzleDifficulty,
  PuzzleTopicCategory,
  TimeControlConfig,
  Tournament,
  TournamentMatchResult,
  TournamentParticipant,
  TournamentResult,
  TournamentRound,
  TournamentStandingRow,
  VALID_PUZZLE_DIFFICULTIES,
  VALID_PUZZLE_TOPIC_CATEGORIES,
  isValidCustomPuzzleRecord,
  isValidLearnCourseRecord,
  recordMatchResult,
  sanitizeSourcePgnForStorage,
} from '../../chess';
import {translateAuthError} from './authErrors';
import {executeWithJwtRetry, isJwtOrUnauthorizedError} from './sessionGuard';
import type {
  CustomPuzzleRow,
  Database,
  Json,
  LearnCourseRow,
  TournamentRow,
} from './database.types';
import type {
  AdminUserPresenceRecord,
  LiveWsActivity,
  LiveWsUserPresence,
} from '../../utils/presenceHelpers';

export type AdminServiceResult<T> =
  | {ok: true; data: T}
  | {ok: false; error: string};

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

interface PostgrestErrorLike {
  code?: string;
  status?: number;
  message?: string;
  details?: string;
  hint?: string;
}

export function translateAdminDbError(error: unknown): string {
  if (error && typeof error === 'object') {
    const err = error as PostgrestErrorLike;
    const code = (err.code ?? '').toUpperCase();
    const message = (err.message ?? '').toLowerCase();
    const details = (err.details ?? '').toLowerCase();

    if (isJwtOrUnauthorizedError(err)) {
      return 'Сессия аккаунта истекла или требует обновления. Обновите страницу или войдите заново.';
    }

    if (code === '42501' || message.includes('row-level security') || message.includes('permission denied')) {
      return 'Недостаточно прав для выполнения операции (требуется роль администратора).';
    }

    if (code === '23514') {
      if (message.includes('custom_puzzles_source_pgn_chk')) {
        return 'Исходный PGN превышает допустимый размер для сохранения в базе.';
      }
      if (message.includes('custom_puzzles_solution_chk')) {
        return `Линия решения должна содержать нечётное число ходов (от 1 до ${MAX_CUSTOM_PUZZLE_SOLUTION_PLIES} полуходов).`;
      }
      if (message.includes('custom_puzzles_description_chk')) {
        return `Описание задачи не должно превышать ${MAX_CUSTOM_PUZZLE_DESCRIPTION_LENGTH} символов.`;
      }
      if (message.includes('custom_puzzles_title_chk')) {
        return 'Название задачи должно содержать от 2 до 160 символов.';
      }
      if (message.includes('custom_puzzles_fen_chk')) {
        return 'Некорректная длина или формат FEN позиции.';
      }
      if (message.includes('custom_puzzles_hints_obj_chk')) {
        return 'Текст подсказок превышает допустимый размер.';
      }
      if (message.includes('custom_puzzles_rating_chk')) {
        return 'Рейтинг задачи должен быть в диапазоне от 100 до 3500.';
      }
      if (message.includes('tournaments_name_chk')) {
        return 'Название турнира должно содержать от 3 до 48 символов.';
      }
      if (message.includes('learn_courses_title_chk')) {
        return 'Название курса должно содержать от 2 до 160 символов.';
      }
      if (message.includes('learn_courses_description_chk')) {
        return 'Описание курса не должно превышать 1000 символов.';
      }
      if (message.includes('learn_courses_lessons_arr_chk')) {
        return 'Содержимое уроков курса превышает допустимый размер.';
      }
      return 'Данные не прошли проверку ограничений базы данных.';
    }

    if (code === '22P02') {
      return 'Некорректный формат одного из полей запроса (например, идентификатора).';
    }

    if (code === '22001') {
      return 'Одно из текстовых полей превышает максимальную длину.';
    }

    if (code === '23503') {
      return 'Связанная запись в базе данных не найдена.';
    }

    if (code === '23505') {
      return 'Запись с таким идентификатором уже существует.';
    }

    if (code === 'PGRST204' || code === '42703') {
      return 'Структура таблицы в Supabase устарела: примените актуальные SQL-миграции.';
    }

    if (code === 'PGRST205' || code === '42P01') {
      if (message.includes('learn_courses')) {
        return 'Таблица learn_courses в Supabase не найдена: выполните SQL-миграцию supabase/migrations/202612150001_learn_courses.sql в Supabase SQL Editor.';
      }
      return 'Таблица в Supabase не найдена: примените SQL-миграцию для CRM-модуля.';
    }

    if (
      message.includes('failed to fetch') ||
      message.includes('networkerror') ||
      message.includes('network request failed') ||
      message.includes('fetch failed')
    ) {
      return 'Не удалось подключиться к Supabase. Проверьте интернет-соединение.';
    }

    if (code === 'P0001' && err.message) {
      return err.message;
    }

    if (code || err.message) {
      const suffix = code ? ` [${code}]` : '';
      const detailText =
        err.details && !details.includes('key') ? ` (${err.details})` : '';
      return `Ошибка базы данных${suffix}: ${err.message ?? 'неизвестная ошибка'}${detailText}`;
    }
  }

  return translateAuthError(error);
}

function normalizeHints(raw: Json): {
  theme: string;
  piece: string;
  moveNote?: string;
} {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const obj = raw as Record<string, unknown>;
    return {
      theme:
        typeof obj.theme === 'string' && obj.theme.trim()
          ? obj.theme
          : 'Ищите тактический удар или форсирующий манёвр.',
      piece:
        typeof obj.piece === 'string' && obj.piece.trim()
          ? obj.piece
          : 'Обратите внимание на активные фигуры.',
      ...(typeof obj.moveNote === 'string' && obj.moveNote.trim()
        ? {moveNote: obj.moveNote.trim()}
        : {}),
    };
  }
  return {
    theme: 'Ищите тактический удар или форсирующий манёвр.',
    piece: 'Обратите внимание на активные фигуры.',
  };
}

function extractAlternativeMovesFromHints(
  raw: Json
): Record<number, string[]> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const rawAlts = (raw as Record<string, unknown>).alternativeMoves;
  if (!rawAlts || typeof rawAlts !== 'object' || Array.isArray(rawAlts)) {
    return undefined;
  }
  const result: Record<number, string[]> = {};
  for (const [key, value] of Object.entries(rawAlts as Record<string, unknown>)) {
    const ply = Number(key);
    if (!Number.isInteger(ply) || ply < 0 || !Array.isArray(value)) continue;
    const moves = Array.from(
      new Set(value.map((m) => String(m).trim()).filter(Boolean))
    ).slice(0, 10);
    if (moves.length > 0) {
      result[ply] = moves;
    }
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

export function mapCustomPuzzleRowToRecord(
  row: CustomPuzzleRow
): CustomPuzzleRecord | null {
  const alternativeMoves = extractAlternativeMovesFromHints(row.hints);
  const candidate: CustomPuzzleRecord = {
    id: row.id,
    title: row.title,
    description: row.description,
    fen: row.fen,
    sideToMove: row.side_to_move,
    solutionMoves: Array.isArray(row.solution_moves) ? row.solution_moves : [],
    ...(alternativeMoves ? {alternativeMoves} : {}),
    rating: row.rating,
    category: row.category as PuzzleTopicCategory,
    difficulty: row.difficulty as PuzzleDifficulty,
    themes: Array.isArray(row.themes) ? row.themes : [],
    hints: normalizeHints(row.hints),
    sourcePgn: row.source_pgn,
    isPublished: row.is_published,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };

  return isValidCustomPuzzleRecord(candidate) ? candidate : null;
}

export function mapTournamentRowToTournament(
  row: TournamentRow
): Tournament {
  const tc =
    row.time_control && typeof row.time_control === 'object' && !Array.isArray(row.time_control)
      ? (row.time_control as unknown as TimeControlConfig)
      : {
          id: '5+0',
          category: 'blitz' as const,
          initialSeconds: 300,
          incrementSeconds: 0,
          displayTime: '5+0',
          label: 'Blitz',
        };

  return {
    id: row.id,
    name: row.name,
    description: row.description,
    format: row.format,
    timeControl: tc,
    maxParticipants: row.max_participants,
    allowRegistration: row.allow_registration,
    participants: Array.isArray(row.participants)
      ? (row.participants as unknown as TournamentParticipant[])
      : [],
    status: row.status,
    createdAt: row.created_at,
    startedAt: row.started_at,
    completedAt: row.completed_at,
    createdBy: row.created_by ?? 'admin',
    rounds: Array.isArray(row.rounds)
      ? (row.rounds as unknown as TournamentRound[])
      : [],
    standings: Array.isArray(row.standings)
      ? (row.standings as unknown as TournamentStandingRow[])
      : [],
    result:
      row.result && typeof row.result === 'object' && !Array.isArray(row.result)
        ? (row.result as unknown as TournamentResult)
        : null,
    isLocal: false,
  };
}

export async function fetchPublishedCustomPuzzles(
  client: SupabaseClient<Database>
): Promise<AdminServiceResult<CustomPuzzleRecord[]>> {
  try {
    const {data, error} = await executeWithJwtRetry(
      client,
      async () =>
        await client
          .from('custom_puzzles')
          .select('*')
          .eq('is_published', true)
          .order('created_at', {ascending: false}),
      {allowAnonFallback: true}
    );

    if (error) {
      return {ok: false, error: translateAdminDbError(error)};
    }

    const mapped = (data ?? [])
      .map(mapCustomPuzzleRowToRecord)
      .filter((item): item is CustomPuzzleRecord => item !== null);
    return {ok: true, data: mapped};
  } catch (err) {
    return {ok: false, error: translateAdminDbError(err)};
  }
}

export async function fetchAdminCustomPuzzles(
  client: SupabaseClient<Database>
): Promise<AdminServiceResult<CustomPuzzleRecord[]>> {
  try {
    const {data, error} = await executeWithJwtRetry(client, async () =>
      await client
        .from('custom_puzzles')
        .select('*')
        .order('updated_at', {ascending: false})
    );

    if (error) {
      return {ok: false, error: translateAdminDbError(error)};
    }

    const mapped = (data ?? [])
      .map(mapCustomPuzzleRowToRecord)
      .filter((item): item is CustomPuzzleRecord => item !== null);
    return {ok: true, data: mapped};
  } catch (err) {
    return {ok: false, error: translateAdminDbError(err)};
  }
}

export async function saveCustomPuzzleToCloud(
  client: SupabaseClient<Database>,
  record: CustomPuzzleRecord,
  userId: string
): Promise<AdminServiceResult<CustomPuzzleRecord>> {
  const id = (record.id ?? '').trim();
  if (!/^[a-zA-Z0-9_-]{3,64}$/.test(id)) {
    return {ok: false, error: 'Некорректный идентификатор задачи.'};
  }

  const title = (record.title ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, 160);
  if (title.length < 2) {
    return {ok: false, error: 'Название задачи должно содержать не менее 2 символов.'};
  }

  const description = (record.description ?? '')
    .trim()
    .slice(0, MAX_CUSTOM_PUZZLE_DESCRIPTION_LENGTH);

  const fen = (record.fen ?? '').trim();
  if (fen.length < 12 || fen.length > MAX_CUSTOM_PUZZLE_FEN_LENGTH) {
    return {ok: false, error: 'Некорректная длина FEN позиции.'};
  }

  const sideToMove = record.sideToMove === 'b' ? 'b' : 'w';
  const solutionMoves = Array.isArray(record.solutionMoves)
    ? record.solutionMoves.map((m) => String(m).trim()).filter(Boolean)
    : [];
  if (
    solutionMoves.length === 0 ||
    solutionMoves.length > MAX_CUSTOM_PUZZLE_SOLUTION_PLIES ||
    solutionMoves.length % 2 === 0
  ) {
    return {
      ok: false,
      error: `Линия решения должна содержать нечётное число ходов (от 1 до ${MAX_CUSTOM_PUZZLE_SOLUTION_PLIES} полуходов).`,
    };
  }

  const category = VALID_PUZZLE_TOPIC_CATEGORIES.includes(record.category)
    ? record.category
    : 'tactics';
  const difficulty = VALID_PUZZLE_DIFFICULTIES.includes(record.difficulty)
    ? record.difficulty
    : 'medium';

  const parsedRating = Number(record.rating);
  const rating = Number.isFinite(parsedRating)
    ? Math.max(100, Math.min(3500, Math.round(parsedRating)))
    : 1400;

  const themes = Array.isArray(record.themes)
    ? Array.from(
        new Set(
          record.themes
            .map((t) => String(t).trim().slice(0, 64))
            .filter(Boolean)
        )
      ).slice(0, 10)
    : [];

  const normalizedHints = normalizeHints(record.hints as unknown as Json);
  const normalizedAlts = extractAlternativeMovesFromHints({
    alternativeMoves: record.alternativeMoves ?? null,
  } as unknown as Json);
  const hints: Json = normalizedAlts
    ? ({
        ...normalizedHints,
        alternativeMoves: normalizedAlts,
      } as unknown as Json)
    : (normalizedHints as unknown as Json);
  const hintsJson = JSON.stringify(hints);
  const hintsBytes =
    typeof TextEncoder !== 'undefined'
      ? new TextEncoder().encode(hintsJson).length
      : hintsJson.length * 3;
  if (hintsBytes > MAX_CUSTOM_PUZZLE_HINTS_BYTES) {
    return {ok: false, error: 'Текст подсказок превышает допустимый размер.'};
  }

  const createdByUuid = isValidUuid(record.createdBy)
    ? record.createdBy.trim()
    : isValidUuid(userId)
      ? userId.trim()
      : null;

  const safeSourcePgn = sanitizeSourcePgnForStorage(record.sourcePgn);

  try {
    const {data, error} = await executeWithJwtRetry(client, async () =>
      await client
        .from('custom_puzzles')
        .upsert(
          {
            id,
            title,
            description,
            fen,
            side_to_move: sideToMove,
            solution_moves: solutionMoves,
            rating,
            category,
            difficulty,
            themes,
            hints: hints as unknown as Json,
            source_pgn: safeSourcePgn,
            is_published: Boolean(record.isPublished),
            created_by: createdByUuid,
            updated_at: new Date().toISOString(),
          },
          {onConflict: 'id'}
        )
        .select('*')
        .single()
    );

    if (error) {
      return {ok: false, error: translateAdminDbError(error)};
    }

    const mapped = mapCustomPuzzleRowToRecord(data);
    if (!mapped) {
      return {ok: false, error: 'Не удалось прочитать сохранённую задачу.'};
    }
    return {ok: true, data: mapped};
  } catch (err) {
    return {ok: false, error: translateAdminDbError(err)};
  }
}

export async function deleteCustomPuzzleFromCloud(
  client: SupabaseClient<Database>,
  puzzleId: string
): Promise<AdminServiceResult<null>> {
  try {
    const {error} = await executeWithJwtRetry(client, async () =>
      await client
        .from('custom_puzzles')
        .delete()
        .eq('id', puzzleId)
    );
    if (error) {
      return {ok: false, error: translateAdminDbError(error)};
    }
    return {ok: true, data: null};
  } catch (err) {
    return {ok: false, error: translateAdminDbError(err)};
  }
}

export async function fetchSharedTournaments(
  client: SupabaseClient<Database>
): Promise<AdminServiceResult<Tournament[]>> {
  try {
    const {data, error} = await executeWithJwtRetry(
      client,
      async () =>
        await client
          .from('tournaments')
          .select('*')
          .order('created_at', {ascending: false}),
      {allowAnonFallback: true}
    );

    if (error) {
      return {ok: false, error: translateAdminDbError(error)};
    }

    return {
      ok: true,
      data: (data ?? []).map(mapTournamentRowToTournament),
    };
  } catch (err) {
    return {ok: false, error: translateAdminDbError(err)};
  }
}

export async function createSharedTournament(
  client: SupabaseClient<Database>,
  tournament: Tournament,
  userId: string
): Promise<AdminServiceResult<Tournament>> {
  try {
    if (
      tournament.format !== 'round_robin' &&
      tournament.format !== 'single_elimination'
    ) {
      return {ok: false, error: 'Неподдерживаемый формат турнира.'};
    }

    const {data, error} = await client
      .from('tournaments')
      .insert({
        id: tournament.id,
        name: tournament.name,
        description: tournament.description,
        format: tournament.format,
        time_control: tournament.timeControl as unknown as Json,
        max_participants: tournament.maxParticipants,
        allow_registration: tournament.allowRegistration,
        status: tournament.status,
        participants: tournament.participants as unknown as Json,
        rounds: tournament.rounds as unknown as Json,
        standings: tournament.standings as unknown as Json,
        result: tournament.result as unknown as Json | null,
        created_by: isValidUuid(userId) ? userId.trim() : null,
        started_at: tournament.startedAt,
        completed_at: tournament.completedAt,
      })
      .select('*')
      .single();

    if (error) {
      return {ok: false, error: translateAdminDbError(error)};
    }
    return {ok: true, data: mapTournamentRowToTournament(data)};
  } catch (err) {
    return {ok: false, error: translateAdminDbError(err)};
  }
}

export async function updateSharedTournament(
  client: SupabaseClient<Database>,
  tournament: Tournament
): Promise<AdminServiceResult<Tournament>> {
  try {
    const {data, error} = await client
      .from('tournaments')
      .update({
        name: tournament.name,
        description: tournament.description,
        allow_registration: tournament.allowRegistration,
        status: tournament.status,
        participants: tournament.participants as unknown as Json,
        rounds: tournament.rounds as unknown as Json,
        standings: tournament.standings as unknown as Json,
        result: tournament.result as unknown as Json | null,
        started_at: tournament.startedAt,
        completed_at: tournament.completedAt,
        updated_at: new Date().toISOString(),
      })
      .eq('id', tournament.id)
      .select('*')
      .single();

    if (error) {
      return {ok: false, error: translateAdminDbError(error)};
    }
    return {ok: true, data: mapTournamentRowToTournament(data)};
  } catch (err) {
    return {ok: false, error: translateAdminDbError(err)};
  }
}

export async function deleteSharedTournament(
  client: SupabaseClient<Database>,
  tournamentId: string
): Promise<AdminServiceResult<null>> {
  try {
    const {error} = await client
      .from('tournaments')
      .delete()
      .eq('id', tournamentId);
    if (error) {
      return {ok: false, error: translateAdminDbError(error)};
    }
    return {ok: true, data: null};
  } catch (err) {
    return {ok: false, error: translateAdminDbError(err)};
  }
}

export async function joinSharedTournament(
  client: SupabaseClient<Database>,
  tournamentId: string
): Promise<AdminServiceResult<Tournament>> {
  try {
    const {data, error} = await client.rpc('join_tournament', {
      p_tournament_id: tournamentId,
    });
    if (error) {
      return {ok: false, error: translateAdminDbError(error)};
    }
    if (!data) {
      return {ok: false, error: 'Не удалось получить данные турнира.'};
    }
    return {ok: true, data: mapTournamentRowToTournament(data)};
  } catch (err) {
    return {ok: false, error: translateAdminDbError(err)};
  }
}

export async function leaveSharedTournament(
  client: SupabaseClient<Database>,
  tournamentId: string
): Promise<AdminServiceResult<Tournament>> {
  try {
    const {data, error} = await client.rpc('leave_tournament', {
      p_tournament_id: tournamentId,
    });
    if (error) {
      return {ok: false, error: translateAdminDbError(error)};
    }
    if (!data) {
      return {ok: false, error: 'Не удалось получить данные турнира.'};
    }
    return {ok: true, data: mapTournamentRowToTournament(data)};
  } catch (err) {
    return {ok: false, error: translateAdminDbError(err)};
  }
}

export async function fetchSharedTournamentById(
  client: SupabaseClient<Database>,
  tournamentId: string
): Promise<AdminServiceResult<Tournament>> {
  try {
    const {data, error} = await executeWithJwtRetry(
      client,
      async () =>
        await client
          .from('tournaments')
          .select('*')
          .eq('id', tournamentId)
          .maybeSingle(),
      {allowAnonFallback: true}
    );

    if (error) {
      return {ok: false, error: translateAdminDbError(error)};
    }
    if (!data) {
      return {ok: false, error: 'Турнир не найден.'};
    }
    return {ok: true, data: mapTournamentRowToTournament(data)};
  } catch (err) {
    return {ok: false, error: translateAdminDbError(err)};
  }
}

function isMissingTournamentRpcError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as PostgrestErrorLike;
  const code = (err.code ?? '').toUpperCase();
  const message = (err.message ?? '').toLowerCase();
  return (
    code === '42883' ||
    code === 'PGRST202' ||
    message.includes('could not find the function') ||
    (message.includes('record_tournament_match_result') &&
      message.includes('does not exist'))
  );
}

function findMatchInTournament(tournament: Tournament, matchId: string) {
  for (const round of tournament.rounds) {
    const match = round.matches.find((m) => m.id === matchId);
    if (match) return match;
  }
  return null;
}

export async function recordSharedTournamentMatchResult(
  client: SupabaseClient<Database>,
  params: {
    tournamentId: string;
    matchId: string;
    result: Exclude<TournamentMatchResult, 'bye'>;
    pgn?: string | null;
    allowAdminUpdateFallback?: boolean;
  }
): Promise<AdminServiceResult<Tournament>> {
  try {
    const {data, error} = await executeWithJwtRetry(client, async () =>
      await client.rpc('record_tournament_match_result', {
        p_tournament_id: params.tournamentId,
        p_match_id: params.matchId,
        p_result: params.result,
        p_pgn: params.pgn ?? null,
      })
    );

    if (!error && data) {
      return {ok: true, data: mapTournamentRowToTournament(data)};
    }

    if (isMissingTournamentRpcError(error)) {
      const latestRes = await fetchSharedTournamentById(client, params.tournamentId);
      if (!latestRes.ok) {
        return latestRes;
      }
      const existingMatch = findMatchInTournament(latestRes.data, params.matchId);
      if (existingMatch && existingMatch.result === params.result) {
        return {ok: true, data: latestRes.data};
      }
      const applied = recordMatchResult(
        latestRes.data,
        params.matchId,
        params.result,
        params.pgn ?? null
      );
      if (!applied.ok) {
        return {ok: false, error: applied.error};
      }
      if (params.allowAdminUpdateFallback) {
        return await updateSharedTournament(client, applied.tournament);
      }
      return {
        ok: false,
        error:
          'Для автоматической записи результатов от игроков примените SQL-миграцию supabase/migrations/202612160001_tournament_online_match_rpc.sql в Supabase SQL Editor.',
      };
    }

    const msg = error ? translateAdminDbError(error) : 'Не удалось сохранить результат матча.';
    if (msg.includes('Результат этого матча уже зафиксирован')) {
      const latestRes = await fetchSharedTournamentById(client, params.tournamentId);
      if (latestRes.ok) {
        const existingMatch = findMatchInTournament(latestRes.data, params.matchId);
        if (existingMatch && existingMatch.result === params.result) {
          return {ok: true, data: latestRes.data};
        }
      }
    }
    return {ok: false, error: msg};
  } catch (err) {
    return {ok: false, error: translateAdminDbError(err)};
  }
}

const VALID_LEARN_CATEGORIES: ReadonlySet<LearnCategoryId> = new Set([
  'basics',
  'tactics',
  'openings',
  'endgame',
]);

export function isMissingLearnCoursesTableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as PostgrestErrorLike;
  const code = (err.code ?? '').toUpperCase();
  const message = (err.message ?? '').toLowerCase();
  return (
    (code === 'PGRST205' || code === '42P01') &&
    (message.includes('learn_courses') || code === 'PGRST205' || code === '42P01')
  );
}

export function mapLearnCourseRowToRecord(
  row: LearnCourseRow
): LearnCourseRecord | null {
  const candidate: LearnCourseRecord = {
    id: row.id,
    title: row.title,
    description: row.description ?? '',
    category: VALID_LEARN_CATEGORIES.has(row.category) ? row.category : 'tactics',
    levelLabel: typeof row.level_label === 'string' ? row.level_label : '',
    isPublished: Boolean(row.is_published),
    lessons: Array.isArray(row.lessons)
      ? (row.lessons as unknown as LearnCourseRecord['lessons'])
      : [],
    createdBy: row.created_by ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };

  return isValidLearnCourseRecord(candidate) ? candidate : null;
}

export async function fetchPublishedLearnCourses(
  client: SupabaseClient<Database>
): Promise<AdminServiceResult<LearnCourseRecord[]>> {
  try {
    const {data, error} = await executeWithJwtRetry(
      client,
      async () =>
        await client
          .from('learn_courses')
          .select('*')
          .eq('is_published', true)
          .order('updated_at', {ascending: false}),
      {allowAnonFallback: true}
    );

    if (error) {
      return {ok: false, error: translateAdminDbError(error)};
    }

    const mapped = (data ?? [])
      .map(mapLearnCourseRowToRecord)
      .filter((item): item is LearnCourseRecord => item !== null);
    return {ok: true, data: mapped};
  } catch (err) {
    return {ok: false, error: translateAdminDbError(err)};
  }
}

export async function fetchAdminLearnCourses(
  client: SupabaseClient<Database>
): Promise<AdminServiceResult<LearnCourseRecord[]> & {missingTable?: boolean}> {
  try {
    const {data, error} = await executeWithJwtRetry(client, async () =>
      await client
        .from('learn_courses')
        .select('*')
        .order('updated_at', {ascending: false})
    );

    if (error) {
      return {
        ok: false,
        error: translateAdminDbError(error),
        missingTable: isMissingLearnCoursesTableError(error),
      };
    }

    const mapped = (data ?? [])
      .map(mapLearnCourseRowToRecord)
      .filter((item): item is LearnCourseRecord => item !== null);
    return {ok: true, data: mapped};
  } catch (err) {
    return {ok: false, error: translateAdminDbError(err)};
  }
}

export async function saveLearnCourseToCloud(
  client: SupabaseClient<Database>,
  course: LearnCourseRecord,
  userId: string
): Promise<AdminServiceResult<LearnCourseRecord> & {missingTable?: boolean}> {
  const id = (course.id ?? '').trim();
  if (!/^[a-zA-Z0-9_-]{3,80}$/.test(id)) {
    return {ok: false, error: 'Некорректный идентификатор курса.'};
  }

  const title = (course.title ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, 160);
  if (title.length < 2) {
    return {ok: false, error: 'Название курса должно содержать не менее 2 символов.'};
  }

  const description = (course.description ?? '').trim().slice(0, 1000);
  const category: LearnCategoryId = VALID_LEARN_CATEGORIES.has(course.category)
    ? course.category
    : 'tactics';
  const levelLabel = (course.levelLabel ?? '').trim().slice(0, 80);

  if (!isValidLearnCourseRecord({...course, id, title, description, category, levelLabel})) {
    return {ok: false, error: 'Структура курса или уроков не прошла проверку.'};
  }

  const lessonsJson = course.lessons as unknown as Json;
  const lessonsText = JSON.stringify(lessonsJson);
  const lessonsBytes =
    typeof TextEncoder !== 'undefined'
      ? new TextEncoder().encode(lessonsText).length
      : lessonsText.length * 3;
  if (lessonsBytes > 524288) {
    return {ok: false, error: 'Курс превышает допустимый размер (512 КБ) для сохранения в облаке.'};
  }

  const createdByUuid = isValidUuid(course.createdBy)
    ? course.createdBy.trim()
    : isValidUuid(userId)
      ? userId.trim()
      : null;

  try {
    const {data, error} = await executeWithJwtRetry(client, async () =>
      await client
        .from('learn_courses')
        .upsert(
          {
            id,
            title,
            description,
            category,
            level_label: levelLabel,
            is_published: Boolean(course.isPublished),
            lessons: lessonsJson,
            created_by: createdByUuid,
            updated_at: new Date().toISOString(),
          },
          {onConflict: 'id'}
        )
        .select('*')
        .single()
    );

    if (error) {
      return {
        ok: false,
        error: translateAdminDbError(error),
        missingTable: isMissingLearnCoursesTableError(error),
      };
    }

    const mapped = mapLearnCourseRowToRecord(data);
    if (!mapped) {
      return {ok: false, error: 'Не удалось прочитать сохранённый курс.'};
    }
    return {ok: true, data: mapped};
  } catch (err) {
    return {ok: false, error: translateAdminDbError(err)};
  }
}

export async function deleteLearnCourseFromCloud(
  client: SupabaseClient<Database>,
  courseId: string
): Promise<AdminServiceResult<null> & {missingTable?: boolean}> {
  try {
    const {error} = await executeWithJwtRetry(client, async () =>
      await client
        .from('learn_courses')
        .delete()
        .eq('id', courseId)
    );
    if (error) {
      return {
        ok: false,
        error: translateAdminDbError(error),
        missingTable: isMissingLearnCoursesTableError(error),
      };
    }
    return {ok: true, data: null};
  } catch (err) {
    return {ok: false, error: translateAdminDbError(err)};
  }
}

export function isMissingAdminPresenceRpcError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as PostgrestErrorLike;
  const code = (err.code ?? '').toUpperCase();
  const message = (err.message ?? '').toLowerCase();
  return (
    code === '42883' ||
    code === 'PGRST202' ||
    message.includes('could not find the function') ||
    (message.includes('get_admin_users_presence') &&
      message.includes('does not exist'))
  );
}

export async function fetchAdminUsersPresence(
  client: SupabaseClient<Database>,
  limit = 250,
  offset = 0
): Promise<
  | {ok: true; data: AdminUserPresenceRecord[]; totalCount: number}
  | {ok: false; error: string; missingRpc?: boolean}
> {
  const safeLimit = Math.max(1, Math.min(500, Math.round(limit)));
  const safeOffset = Math.max(0, Math.round(offset));

  try {
    const {data, error} = await executeWithJwtRetry(client, async () =>
      await client.rpc('get_admin_users_presence', {
        p_limit: safeLimit,
        p_offset: safeOffset,
      })
    );

    if (error) {
      const missingRpc = isMissingAdminPresenceRpcError(error);
      return {
        ok: false,
        error: missingRpc
          ? 'RPC-функция get_admin_users_presence не найдена в Supabase: примените SQL-миграцию supabase/migrations/202612160002_admin_users_presence.sql.'
          : translateAdminDbError(error),
        missingRpc,
      };
    }

    const rows = Array.isArray(data) ? data : [];
    const totalCount =
      rows.length > 0 && typeof rows[0].total_count === 'number'
        ? rows[0].total_count
        : rows.length;

    const mapped: AdminUserPresenceRecord[] = rows.map((row) => ({
      id: row.id,
      username: row.username,
      displayName: row.display_name,
      avatarUrl: row.avatar_url ?? null,
      role: row.role === 'admin' ? 'admin' : 'user',
      lastSeenAt: row.last_seen_at ?? null,
      createdAt: row.created_at,
    }));

    return {ok: true, data: mapped, totalCount};
  } catch (err) {
    return {ok: false, error: translateAdminDbError(err)};
  }
}

function resolveOnlineUsersApiUrl(): string {
  const configured = (
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env.VITE_GAME_SERVER_URL ?? '')
      : ''
  ).trim();
  if (!configured) {
    return '/api/admin/online-users';
  }

  let normalized = configured;
  if (normalized.startsWith('wss://')) {
    normalized = `https://${normalized.slice('wss://'.length)}`;
  } else if (normalized.startsWith('ws://')) {
    normalized = `http://${normalized.slice('ws://'.length)}`;
  } else if (!normalized.startsWith('https://') && !normalized.startsWith('http://')) {
    const isLocal =
      normalized.startsWith('localhost') || normalized.startsWith('127.0.0.1');
    normalized = `${isLocal ? 'http://' : 'https://'}${normalized}`;
  }

  try {
    return `${new URL(normalized).origin}/api/admin/online-users`;
  } catch {
    return '/api/admin/online-users';
  }
}

export async function fetchAdminLiveWsUsers(
  accessToken: string | null | undefined
): Promise<
  | {ok: true; onlineUsers: LiveWsUserPresence[]; serverNow: number}
  | {ok: false; error: string}
> {
  const token = (accessToken ?? '').trim();
  if (!token) {
    return {ok: false, error: 'Требуется авторизованная сессия администратора.'};
  }

  const endpointUrl = resolveOnlineUsersApiUrl();

  const requestHeaders = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/json',
  };

  try {
    let res: Response | null = null;
    try {
      res = await fetch(endpointUrl, {
        method: 'GET',
        headers: requestHeaders,
        cache: 'no-store',
      });
    } catch {
      res = null;
    }

    if (
      endpointUrl !== '/api/admin/online-users' &&
      (!res || res.status === 404)
    ) {
      res = await fetch('/api/admin/online-users', {
        method: 'GET',
        headers: requestHeaders,
        cache: 'no-store',
      });
    }

    if (!res || res.status === 404) {
      return {
        ok: true,
        onlineUsers: [],
        serverNow: Date.now(),
      };
    }

    const payload = (await res.json().catch(() => ({}))) as {
      onlineUsers?: unknown;
      serverNow?: unknown;
      error?: unknown;
    };

    if (!res.ok) {
      return {
        ok: false,
        error:
          typeof payload.error === 'string' && payload.error.trim()
            ? payload.error
            : `Ошибка сервера онлайн-статусов (${res.status}).`,
      };
    }

    const rawList = Array.isArray(payload.onlineUsers) ? payload.onlineUsers : [];
    const onlineUsers: LiveWsUserPresence[] = rawList
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item): LiveWsUserPresence => {
        const activity: LiveWsActivity =
          item.activity === 'in_game' ||
          item.activity === 'waiting_room' ||
          item.activity === 'searching'
            ? item.activity
            : 'online';
        return {
          userId: typeof item.userId === 'string' ? item.userId : '',
          username: typeof item.username === 'string' ? item.username : 'Игрок',
          avatarUrl: typeof item.avatarUrl === 'string' ? item.avatarUrl : undefined,
          activity,
          timeControl: typeof item.timeControl === 'string' ? item.timeControl : undefined,
          roomId: typeof item.roomId === 'string' ? item.roomId : undefined,
          connectionsCount:
            typeof item.connectionsCount === 'number' && Number.isFinite(item.connectionsCount)
              ? item.connectionsCount
              : 1,
        };
      })
      .filter((u) => Boolean(u.userId));

    return {
      ok: true,
      onlineUsers,
      serverNow:
        typeof payload.serverNow === 'number' && Number.isFinite(payload.serverNow)
          ? payload.serverNow
          : Date.now(),
    };
  } catch {
    return {
      ok: true,
      onlineUsers: [],
      serverNow: Date.now(),
    };
  }
}


