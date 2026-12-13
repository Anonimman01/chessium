import type {SupabaseClient} from '@supabase/supabase-js';
import {
  CustomPuzzleRecord,
  PuzzleDifficulty,
  PuzzleTopicCategory,
  TimeControlConfig,
  Tournament,
  TournamentParticipant,
  TournamentResult,
  TournamentRound,
  TournamentStandingRow,
  isValidCustomPuzzleRecord,
} from '../../chess';
import {translateAuthError} from './authErrors';
import type {
  CustomPuzzleRow,
  Database,
  Json,
  TournamentRow,
} from './database.types';

export type AdminServiceResult<T> =
  | {ok: true; data: T}
  | {ok: false; error: string};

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

export function mapCustomPuzzleRowToRecord(
  row: CustomPuzzleRow
): CustomPuzzleRecord | null {
  const candidate: CustomPuzzleRecord = {
    id: row.id,
    title: row.title,
    description: row.description,
    fen: row.fen,
    sideToMove: row.side_to_move,
    solutionMoves: Array.isArray(row.solution_moves) ? row.solution_moves : [],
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
    const {data, error} = await client
      .from('custom_puzzles')
      .select('*')
      .eq('is_published', true)
      .order('created_at', {ascending: false});

    if (error) {
      return {ok: false, error: translateAuthError(error)};
    }

    const mapped = (data ?? [])
      .map(mapCustomPuzzleRowToRecord)
      .filter((item): item is CustomPuzzleRecord => item !== null);
    return {ok: true, data: mapped};
  } catch (err) {
    return {ok: false, error: translateAuthError(err)};
  }
}

export async function fetchAdminCustomPuzzles(
  client: SupabaseClient<Database>
): Promise<AdminServiceResult<CustomPuzzleRecord[]>> {
  try {
    const {data, error} = await client
      .from('custom_puzzles')
      .select('*')
      .order('updated_at', {ascending: false});

    if (error) {
      return {ok: false, error: translateAuthError(error)};
    }

    const mapped = (data ?? [])
      .map(mapCustomPuzzleRowToRecord)
      .filter((item): item is CustomPuzzleRecord => item !== null);
    return {ok: true, data: mapped};
  } catch (err) {
    return {ok: false, error: translateAuthError(err)};
  }
}

export async function saveCustomPuzzleToCloud(
  client: SupabaseClient<Database>,
  record: CustomPuzzleRecord,
  userId: string
): Promise<AdminServiceResult<CustomPuzzleRecord>> {
  try {
    const {data, error} = await client
      .from('custom_puzzles')
      .upsert(
        {
          id: record.id,
          title: record.title,
          description: record.description,
          fen: record.fen,
          side_to_move: record.sideToMove,
          solution_moves: record.solutionMoves,
          rating: record.rating,
          category: record.category,
          difficulty: record.difficulty,
          themes: record.themes,
          hints: record.hints as unknown as Json,
          source_pgn: record.sourcePgn ?? null,
          is_published: record.isPublished,
          created_by: record.createdBy ?? userId,
          updated_at: new Date().toISOString(),
        },
        {onConflict: 'id'}
      )
      .select('*')
      .single();

    if (error) {
      return {ok: false, error: translateAuthError(error)};
    }

    const mapped = mapCustomPuzzleRowToRecord(data);
    if (!mapped) {
      return {ok: false, error: 'Не удалось прочитать сохранённую задачу.'};
    }
    return {ok: true, data: mapped};
  } catch (err) {
    return {ok: false, error: translateAuthError(err)};
  }
}

export async function deleteCustomPuzzleFromCloud(
  client: SupabaseClient<Database>,
  puzzleId: string
): Promise<AdminServiceResult<null>> {
  try {
    const {error} = await client
      .from('custom_puzzles')
      .delete()
      .eq('id', puzzleId);
    if (error) {
      return {ok: false, error: translateAuthError(error)};
    }
    return {ok: true, data: null};
  } catch (err) {
    return {ok: false, error: translateAuthError(err)};
  }
}

export async function fetchSharedTournaments(
  client: SupabaseClient<Database>
): Promise<AdminServiceResult<Tournament[]>> {
  try {
    const {data, error} = await client
      .from('tournaments')
      .select('*')
      .order('created_at', {ascending: false});

    if (error) {
      return {ok: false, error: translateAuthError(error)};
    }

    return {
      ok: true,
      data: (data ?? []).map(mapTournamentRowToTournament),
    };
  } catch (err) {
    return {ok: false, error: translateAuthError(err)};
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
        created_by: userId,
        started_at: tournament.startedAt,
        completed_at: tournament.completedAt,
      })
      .select('*')
      .single();

    if (error) {
      return {ok: false, error: translateAuthError(error)};
    }
    return {ok: true, data: mapTournamentRowToTournament(data)};
  } catch (err) {
    return {ok: false, error: translateAuthError(err)};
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
      return {ok: false, error: translateAuthError(error)};
    }
    return {ok: true, data: mapTournamentRowToTournament(data)};
  } catch (err) {
    return {ok: false, error: translateAuthError(err)};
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
      return {ok: false, error: translateAuthError(error)};
    }
    return {ok: true, data: null};
  } catch (err) {
    return {ok: false, error: translateAuthError(err)};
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
      return {ok: false, error: translateAuthError(error)};
    }
    if (!data) {
      return {ok: false, error: 'Не удалось получить данные турнира.'};
    }
    return {ok: true, data: mapTournamentRowToTournament(data)};
  } catch (err) {
    return {ok: false, error: translateAuthError(err)};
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
      return {ok: false, error: translateAuthError(error)};
    }
    if (!data) {
      return {ok: false, error: 'Не удалось получить данные турнира.'};
    }
    return {ok: true, data: mapTournamentRowToTournament(data)};
  } catch (err) {
    return {ok: false, error: translateAuthError(err)};
  }
}
