import {
  CreateTournamentInput,
  SupportedTournamentFormat,
  TOURNAMENT_CONSTRAINTS,
  Tournament,
  TournamentFilterFormat,
  TournamentFilterStatus,
  TournamentFormat,
  TournamentMatch,
  TournamentMatchResult,
  TournamentParticipant,
  TournamentRound,
  TournamentStandingRow,
  TournamentValidationErrors,
  getTournamentTimeControl,
} from './tournamentTypes';

export function isSupportedFormat(
  format: TournamentFormat
): format is SupportedTournamentFormat {
  return format === 'round_robin' || format === 'single_elimination';
}

export function validateCreateTournamentInput(input: CreateTournamentInput):
  | {ok: true; normalized: CreateTournamentInput}
  | {ok: false; errors: TournamentValidationErrors} {
  const errors: TournamentValidationErrors = {};
  const name = input.name.trim();
  const description = input.description.trim();
  const maxParticipants = Number(input.maxParticipants);

  if (!name) {
    errors.name = 'Введите название турнира';
  } else if (name.length < TOURNAMENT_CONSTRAINTS.nameMin) {
    errors.name = `Минимум ${TOURNAMENT_CONSTRAINTS.nameMin} символа`;
  } else if (name.length > TOURNAMENT_CONSTRAINTS.nameMax) {
    errors.name = `Максимум ${TOURNAMENT_CONSTRAINTS.nameMax} символов`;
  }

  if (description.length > TOURNAMENT_CONSTRAINTS.descriptionMax) {
    errors.description = `Максимум ${TOURNAMENT_CONSTRAINTS.descriptionMax} символов`;
  }

  if (!isSupportedFormat(input.format)) {
    errors.format = 'Этот формат пока недоступен в локальном режиме';
  }

  if (!getTournamentTimeControl(input.timeControlId)) {
    errors.timeControlId = 'Выберите допустимый контроль времени';
  }

  if (
    !Number.isFinite(maxParticipants) ||
    !Number.isInteger(maxParticipants) ||
    maxParticipants < TOURNAMENT_CONSTRAINTS.minParticipants ||
    maxParticipants > TOURNAMENT_CONSTRAINTS.maxParticipants
  ) {
    errors.maxParticipants = `От ${TOURNAMENT_CONSTRAINTS.minParticipants} до ${TOURNAMENT_CONSTRAINTS.maxParticipants} участников`;
  }

  if (Object.keys(errors).length > 0) {
    return {ok: false, errors};
  }

  return {
    ok: true,
    normalized: {
      name,
      description,
      format: input.format,
      timeControlId: input.timeControlId,
      maxParticipants,
      allowRegistration: Boolean(input.allowRegistration),
    },
  };
}

export function createLocalTournament(
  input: CreateTournamentInput,
  creatorId: string,
  nowMs: number = Date.now(),
  idOverride?: string
):
  | {ok: true; tournament: Tournament}
  | {ok: false; errors: TournamentValidationErrors} {
  const validation = validateCreateTournamentInput(input);
  if (!validation.ok) {
    return validation;
  }

  const timeControl = getTournamentTimeControl(validation.normalized.timeControlId)!;
  const createdAt = new Date(nowMs).toISOString();
  const id = idOverride ?? `trn-${nowMs}-${Math.random().toString(36).slice(2, 7)}`;

  return {
    ok: true,
    tournament: {
      id,
      name: validation.normalized.name,
      description: validation.normalized.description,
      format: validation.normalized.format,
      timeControl,
      maxParticipants: validation.normalized.maxParticipants,
      allowRegistration: validation.normalized.allowRegistration,
      participants: [],
      status: validation.normalized.allowRegistration ? 'registration' : 'upcoming',
      createdAt,
      startedAt: null,
      completedAt: null,
      createdBy: creatorId,
      rounds: [],
      standings: [],
      result: null,
      isLocal: true,
    },
  };
}

export type TournamentActionResult =
  | {ok: true; tournament: Tournament}
  | {ok: false; error: string};

export function registerParticipant(
  tournament: Tournament,
  participant: Omit<TournamentParticipant, 'joinedAt' | 'seed'>,
  nowMs: number = Date.now()
): TournamentActionResult {
  if (tournament.status === 'completed' || tournament.status === 'cancelled') {
    return {ok: false, error: 'Турнир уже завершён или отменён'};
  }
  if (tournament.status === 'in_progress') {
    return {ok: false, error: 'Нельзя зарегистрироваться после старта турнира'};
  }
  if (!tournament.allowRegistration || tournament.status === 'upcoming') {
    return {ok: false, error: 'Регистрация в этот турнир закрыта'};
  }
  if (tournament.participants.some((p) => p.id === participant.id)) {
    return {ok: false, error: 'Вы уже зарегистрированы в этом турнире'};
  }
  if (tournament.participants.length >= tournament.maxParticipants) {
    return {ok: false, error: 'Достигнуто максимальное число участников'};
  }

  const nextParticipant: TournamentParticipant = {
    ...participant,
    joinedAt: new Date(nowMs).toISOString(),
    seed: tournament.participants.length + 1,
  };

  return {
    ok: true,
    tournament: {
      ...tournament,
      participants: [...tournament.participants, nextParticipant],
    },
  };
}

export function unregisterParticipant(
  tournament: Tournament,
  participantId: string
): TournamentActionResult {
  if (tournament.status === 'in_progress') {
    return {ok: false, error: 'Нельзя отменить регистрацию во время турнира'};
  }
  if (tournament.status === 'completed' || tournament.status === 'cancelled') {
    return {ok: false, error: 'Турнир уже завершён или отменён'};
  }

  const exists = tournament.participants.some((p) => p.id === participantId);
  if (!exists) {
    return {ok: false, error: 'Участник не найден в списке регистрации'};
  }

  const nextParticipants = tournament.participants
    .filter((p) => p.id !== participantId)
    .map((p, idx) => ({...p, seed: idx + 1}));

  return {
    ok: true,
    tournament: {
      ...tournament,
      participants: nextParticipants,
    },
  };
}

function uniqueParticipants(
  participants: readonly TournamentParticipant[]
): TournamentParticipant[] {
  const seen = new Set<string>();
  const out: TournamentParticipant[] = [];
  for (const p of participants) {
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    out.push(p);
  }
  return out;
}

/**
 * Generates standard Round Robin schedule using the circle rotation method.
 * Guarantees each pair meets exactly once and handles odd counts with BYE.
 */
export function generateRoundRobinRounds(
  participants: readonly TournamentParticipant[],
  tournamentId: string
): TournamentRound[] {
  const list = uniqueParticipants(participants);
  if (list.length < 2) return [];

  const slots: Array<string | null> = list.map((p) => p.id);
  if (slots.length % 2 === 1) {
    slots.push(null); // BYE slot
  }

  const totalSlots = slots.length;
  const totalRounds = totalSlots - 1;
  const half = totalSlots / 2;
  const rotation = [...slots];
  const rounds: TournamentRound[] = [];

  for (let r = 0; r < totalRounds; r += 1) {
    const matches: TournamentMatch[] = [];

    for (let i = 0; i < half; i += 1) {
      const a = rotation[i];
      const b = rotation[totalSlots - 1 - i];
      const matchId = `${tournamentId}-r${r + 1}-m${i + 1}`;

      if (a === null || b === null) {
        const realPlayer = a ?? b;
        matches.push({
          id: matchId,
          roundNumber: r + 1,
          matchIndex: i,
          whiteId: realPlayer,
          blackId: null,
          isBye: true,
          result: 'bye',
          winnerId: realPlayer,
          pgn: null,
          playedAt: null,
          nextMatchId: null,
          nextMatchSlot: null,
        });
      } else {
        // Alternate colors across rounds for fairness
        const swap = r % 2 === 1 && i === 0 ? true : (r + i) % 2 === 1;
        const whiteId = swap ? b : a;
        const blackId = swap ? a : b;
        matches.push({
          id: matchId,
          roundNumber: r + 1,
          matchIndex: i,
          whiteId,
          blackId,
          isBye: false,
          result: null,
          winnerId: null,
          pgn: null,
          playedAt: null,
          nextMatchId: null,
          nextMatchSlot: null,
        });
      }
    }

    rounds.push({
      roundNumber: r + 1,
      name: `Тур ${r + 1}`,
      matches,
    });

    // Fix index 0 and rotate remaining clockwise
    const last = rotation.pop()!;
    rotation.splice(1, 0, last);
  }

  return rounds;
}

function getEliminationRoundName(matchesInRound: number, roundNumber: number): string {
  if (matchesInRound === 1) return 'Финал';
  if (matchesInRound === 2) return 'Полуфинал';
  if (matchesInRound === 4) return '1/4 финала';
  if (matchesInRound === 8) return '1/8 финала';
  return `Раунд ${roundNumber}`;
}

/**
 * Generates power-of-two seeded bracket order:
 * e.g. 4 -> [0, 3, 1, 2], 8 -> [0, 7, 3, 4, 1, 6, 2, 5]
 */
function buildSeedOrder(bracketSize: number): number[] {
  let order = [0];
  while (order.length < bracketSize) {
    const nextSize = order.length * 2;
    const next: number[] = [];
    for (const seed of order) {
      next.push(seed, nextSize - 1 - seed);
    }
    order = next;
  }
  return order;
}

/**
 * Generates Single Elimination bracket with BYE handling for non-power-of-two counts.
 * Top seeds receive BYEs and advance into Round 2 automatically without fabricating games.
 */
export function generateSingleEliminationRounds(
  participants: readonly TournamentParticipant[],
  tournamentId: string
): TournamentRound[] {
  const list = uniqueParticipants(participants);
  if (list.length < 2) return [];

  let bracketSize = 2;
  while (bracketSize < list.length) {
    bracketSize *= 2;
  }

  const totalRounds = Math.log2(bracketSize);
  const rounds: TournamentRound[] = [];

  for (let r = 1; r <= totalRounds; r += 1) {
    const matchCount = bracketSize / Math.pow(2, r);
    const matches: TournamentMatch[] = [];

    for (let m = 0; m < matchCount; m += 1) {
      const nextRound = r + 1;
      const nextMatchId =
        r < totalRounds
          ? `${tournamentId}-r${nextRound}-m${Math.floor(m / 2) + 1}`
          : null;
      const nextMatchSlot = r < totalRounds ? (m % 2 === 0 ? 'white' : 'black') : null;

      matches.push({
        id: `${tournamentId}-r${r}-m${m + 1}`,
        roundNumber: r,
        matchIndex: m,
        whiteId: null,
        blackId: null,
        isBye: false,
        result: null,
        winnerId: null,
        pgn: null,
        playedAt: null,
        nextMatchId,
        nextMatchSlot,
      });
    }

    rounds.push({
      roundNumber: r,
      name: getEliminationRoundName(matchCount, r),
      matches,
    });
  }

  const seedOrder = buildSeedOrder(bracketSize);
  const firstRound = rounds[0];

  for (let i = 0; i < firstRound.matches.length; i += 1) {
    const match = firstRound.matches[i];
    const seedA = seedOrder[i * 2];
    const seedB = seedOrder[i * 2 + 1];
    const playerA = seedA < list.length ? list[seedA].id : null;
    const playerB = seedB < list.length ? list[seedB].id : null;

    match.whiteId = playerA;
    match.blackId = playerB;

    if (playerA && !playerB) {
      match.isBye = true;
      match.result = 'bye';
      match.winnerId = playerA;
    } else if (!playerA && playerB) {
      match.isBye = true;
      match.result = 'bye';
      match.winnerId = playerB;
      match.whiteId = playerB;
      match.blackId = null;
    }

    // Propagate BYE winner into Round 2 slot
    if (match.isBye && match.winnerId && match.nextMatchId && match.nextMatchSlot) {
      const nextRound = rounds[1];
      const nextMatch = nextRound?.matches.find((nm) => nm.id === match.nextMatchId);
      if (nextMatch) {
        if (match.nextMatchSlot === 'white') {
          nextMatch.whiteId = match.winnerId;
        } else {
          nextMatch.blackId = match.winnerId;
        }
      }
    }
  }

  return rounds;
}

export function computeRoundRobinStandings(
  participants: readonly TournamentParticipant[],
  rounds: readonly TournamentRound[]
): TournamentStandingRow[] {
  if (participants.length === 0) return [];

  const stats = new Map<
    string,
    {
      participant: TournamentParticipant;
      points: number;
      wins: number;
      draws: number;
      losses: number;
      gamesPlayed: number;
    }
  >();

  for (const p of participants) {
    stats.set(p.id, {
      participant: p,
      points: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      gamesPlayed: 0,
    });
  }

  for (const round of rounds) {
    for (const match of round.matches) {
      if (match.isBye || !match.result || !match.whiteId || !match.blackId) {
        continue;
      }

      const w = stats.get(match.whiteId);
      const b = stats.get(match.blackId);
      if (!w || !b) continue;

      if (match.result === 'white_win') {
        w.points += 1;
        w.wins += 1;
        w.gamesPlayed += 1;
        b.losses += 1;
        b.gamesPlayed += 1;
      } else if (match.result === 'black_win') {
        b.points += 1;
        b.wins += 1;
        b.gamesPlayed += 1;
        w.losses += 1;
        w.gamesPlayed += 1;
      } else if (match.result === 'draw') {
        w.points += 0.5;
        b.points += 0.5;
        w.draws += 1;
        b.draws += 1;
        w.gamesPlayed += 1;
        b.gamesPlayed += 1;
      }
    }
  }

  const sorted = [...stats.values()].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (a.losses !== b.losses) return a.losses - b.losses;
    return a.participant.displayName.localeCompare(b.participant.displayName, 'ru');
  });

  const rows: TournamentStandingRow[] = [];
  for (let i = 0; i < sorted.length; i += 1) {
    const item = sorted[i];
    const prev = sorted[i - 1];
    const rank =
      prev &&
      prev.points === item.points &&
      prev.wins === item.wins &&
      prev.losses === item.losses
        ? rows[i - 1].rank
        : i + 1;

    rows.push({
      rank,
      participantId: item.participant.id,
      displayName: item.participant.displayName,
      username: item.participant.username,
      avatarUrl: item.participant.avatarUrl,
      points: item.points,
      wins: item.wins,
      draws: item.draws,
      losses: item.losses,
      gamesPlayed: item.gamesPlayed,
    });
  }

  return rows;
}

export function startTournament(
  tournament: Tournament,
  nowMs: number = Date.now()
): TournamentActionResult {
  if (!isSupportedFormat(tournament.format)) {
    return {ok: false, error: 'Этот формат пока недоступен в локальном режиме'};
  }
  if (tournament.status !== 'registration' && tournament.status !== 'upcoming') {
    return {ok: false, error: 'Турнир уже запущен, завершён или отменён'};
  }

  const unique = uniqueParticipants(tournament.participants);
  if (unique.length < 2) {
    return {
      ok: false,
      error:
        'Для запуска турнира нужно минимум 2 реальных участника. В локальном режиме сейчас доступен один локальный профиль.',
    };
  }

  const rounds =
    tournament.format === 'round_robin'
      ? generateRoundRobinRounds(unique, tournament.id)
      : generateSingleEliminationRounds(unique, tournament.id);

  const standings =
    tournament.format === 'round_robin'
      ? computeRoundRobinStandings(unique, rounds)
      : [];

  return {
    ok: true,
    tournament: {
      ...tournament,
      participants: unique,
      status: 'in_progress',
      startedAt: new Date(nowMs).toISOString(),
      rounds,
      standings,
    },
  };
}

export function recordMatchResult(
  tournament: Tournament,
  matchId: string,
  result: Exclude<TournamentMatchResult, 'bye'>,
  pgn: string | null = null,
  nowMs: number = Date.now()
): TournamentActionResult {
  if (tournament.status !== 'in_progress') {
    return {ok: false, error: 'Нельзя записать результат: турнир не активен'};
  }
  if (tournament.format === 'single_elimination' && result === 'draw') {
    return {
      ok: false,
      error: 'В системе на выбывание должен быть определён победитель матча',
    };
  }

  const rounds: TournamentRound[] = tournament.rounds.map((r) => ({
    ...r,
    matches: r.matches.map((m) => ({...m})),
  }));

  let targetMatch: TournamentMatch | undefined;
  for (const round of rounds) {
    const found = round.matches.find((m) => m.id === matchId);
    if (found) {
      targetMatch = found;
      break;
    }
  }

  if (!targetMatch) {
    return {ok: false, error: 'Матч не найден'};
  }
  if (targetMatch.isBye) {
    return {ok: false, error: 'Нельзя изменить результат автоматического прохода (BYE)'};
  }
  if (!targetMatch.whiteId || !targetMatch.blackId) {
    return {ok: false, error: 'Оба участника матча ещё не определены'};
  }
  if (targetMatch.result !== null) {
    return {ok: false, error: 'Результат этого матча уже зафиксирован'};
  }

  const playedAt = new Date(nowMs).toISOString();
  const winnerId =
    result === 'white_win'
      ? targetMatch.whiteId
      : result === 'black_win'
        ? targetMatch.blackId
        : null;

  targetMatch.result = result;
  targetMatch.winnerId = winnerId;
  targetMatch.pgn = pgn;
  targetMatch.playedAt = playedAt;

  if (tournament.format === 'single_elimination') {
    if (targetMatch.nextMatchId && targetMatch.nextMatchSlot && winnerId) {
      for (const round of rounds) {
        const nextMatch = round.matches.find((m) => m.id === targetMatch!.nextMatchId);
        if (nextMatch) {
          if (targetMatch.nextMatchSlot === 'white') {
            nextMatch.whiteId = winnerId;
          } else {
            nextMatch.blackId = winnerId;
          }
          break;
        }
      }
    }

    const finalRound = rounds[rounds.length - 1];
    const finalMatch = finalRound?.matches[0];
    const completed = Boolean(finalMatch && finalMatch.winnerId);
    const champion = completed
      ? tournament.participants.find((p) => p.id === finalMatch!.winnerId)
      : undefined;

    return {
      ok: true,
      tournament: {
        ...tournament,
        rounds,
        status: completed ? 'completed' : 'in_progress',
        completedAt: completed ? playedAt : null,
        result: completed
          ? {
              championId: finalMatch!.winnerId,
              championName: champion?.displayName ?? null,
              completedAt: playedAt,
            }
          : null,
      },
    };
  }

  // Round Robin
  const standings = computeRoundRobinStandings(tournament.participants, rounds);
  const allFinished = rounds.every((r) =>
    r.matches.every((m) => m.isBye || m.result !== null)
  );
  const topRow = standings[0];
  const isTieForFirst =
    standings.length >= 2 &&
    standings[1].points === topRow?.points &&
    standings[1].wins === topRow?.wins &&
    standings[1].losses === topRow?.losses;

  return {
    ok: true,
    tournament: {
      ...tournament,
      rounds,
      standings,
      status: allFinished ? 'completed' : 'in_progress',
      completedAt: allFinished ? playedAt : null,
      result: allFinished
        ? {
            championId: isTieForFirst ? null : topRow?.participantId ?? null,
            championName: isTieForFirst ? null : topRow?.displayName ?? null,
            completedAt: playedAt,
          }
        : null,
    },
  };
}

export function cancelTournament(tournament: Tournament): TournamentActionResult {
  if (tournament.status === 'completed' || tournament.status === 'cancelled') {
    return {ok: false, error: 'Турнир уже завершён или отменён'};
  }
  return {
    ok: true,
    tournament: {
      ...tournament,
      status: 'cancelled',
    },
  };
}

export function filterTournaments(
  tournaments: readonly Tournament[],
  statusFilter: TournamentFilterStatus,
  formatFilter: TournamentFilterFormat,
  currentUserId: string
): Tournament[] {
  return tournaments.filter((t) => {
    if (formatFilter !== 'all' && t.format !== formatFilter) {
      return false;
    }
    if (statusFilter === 'all') return true;
    if (statusFilter === 'mine') {
      return (
        t.createdBy === currentUserId ||
        t.participants.some((p) => p.id === currentUserId)
      );
    }
    return t.status === statusFilter;
  });
}
