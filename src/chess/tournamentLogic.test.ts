import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {StorageLike} from './localGameStorage';
import {
  cancelTournament,
  computeRoundRobinStandings,
  createLocalTournament,
  filterTournaments,
  generateRoundRobinRounds,
  generateSingleEliminationRounds,
  recordMatchResult,
  registerParticipant,
  startTournament,
  unregisterParticipant,
  validateCreateTournamentInput,
} from './tournamentLogic';
import {
  TOURNAMENTS_STORAGE_KEY,
  TOURNAMENTS_STORAGE_VERSION,
  clearTournaments,
  loadTournaments,
  saveTournaments,
} from './tournamentStorage';
import {Tournament, TournamentParticipant} from './tournamentTypes';

function makeParticipants(count: number): TournamentParticipant[] {
  return Array.from({length: count}, (_, i) => ({
    id: `p-${i + 1}`,
    username: `player${i + 1}`,
    displayName: `Player ${i + 1}`,
    avatarUrl: '/assets/chessium/avatar-player.png',
    joinedAt: new Date(1700000000000 + i * 1000).toISOString(),
    seed: i + 1,
  }));
}

function makeMemoryStorage(initial: Record<string, string> = {}): StorageLike & {
  data: Map<string, string>;
} {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    data,
    getItem(key: string) {
      return data.has(key) ? data.get(key)! : null;
    },
    setItem(key: string, value: string) {
      data.set(key, value);
    },
    removeItem(key: string) {
      data.delete(key);
    },
  };
}

function makeTournamentWithPlayers(
  format: 'round_robin' | 'single_elimination',
  count: number,
  id = `trn-${format}-${count}`
): Tournament {
  const created = createLocalTournament(
    {
      name: `Test ${format} ${count}`,
      description: 'Unit test tournament',
      format,
      timeControlId: '5+0',
      maxParticipants: Math.max(2, count),
      allowRegistration: true,
    },
    'p-1',
    1700000000000,
    id
  );
  assert.equal(created.ok, true);
  if (!created.ok) throw new Error('Expected tournament creation to succeed');

  let t = created.tournament;
  for (const p of makeParticipants(count)) {
    const reg = registerParticipant(t, {
      id: p.id,
      username: p.username,
      displayName: p.displayName,
      avatarUrl: p.avatarUrl,
    });
    assert.equal(reg.ok, true);
    if (reg.ok) t = reg.tournament;
  }
  return t;
}

describe('tournament creation validation', () => {
  it('accepts valid Round Robin and Single Elimination configs', () => {
    const rr = validateCreateTournamentInput({
      name: 'Вечерний турнир',
      description: 'Проверка круговой системы',
      format: 'round_robin',
      timeControlId: '5+0',
      maxParticipants: 8,
      allowRegistration: true,
    });
    assert.equal(rr.ok, true);

    const se = validateCreateTournamentInput({
      name: 'Кубок выходного дня',
      description: '',
      format: 'single_elimination',
      timeControlId: '3+2',
      maxParticipants: 16,
      allowRegistration: false,
    });
    assert.equal(se.ok, true);
  });

  it('rejects unsupported formats (arena, swiss)', () => {
    const arena = validateCreateTournamentInput({
      name: 'Arena Cup',
      description: '',
      format: 'arena',
      timeControlId: '3+0',
      maxParticipants: 8,
      allowRegistration: true,
    });
    assert.equal(arena.ok, false);
    if (!arena.ok) assert.ok(arena.errors.format);

    const swiss = validateCreateTournamentInput({
      name: 'Swiss Cup',
      description: '',
      format: 'swiss',
      timeControlId: '5+3',
      maxParticipants: 8,
      allowRegistration: true,
    });
    assert.equal(swiss.ok, false);
    if (!swiss.ok) assert.ok(swiss.errors.format);
  });

  it('enforces name length, description length, time control, and participant bounds', () => {
    const bad = validateCreateTournamentInput({
      name: 'ab',
      description: 'x'.repeat(241),
      format: 'round_robin',
      timeControlId: '99+99',
      maxParticipants: 1,
      allowRegistration: true,
    });
    assert.equal(bad.ok, false);
    if (!bad.ok) {
      assert.ok(bad.errors.name);
      assert.ok(bad.errors.description);
      assert.ok(bad.errors.timeControlId);
      assert.ok(bad.errors.maxParticipants);
    }

    const tooMany = validateCreateTournamentInput({
      name: 'Valid Name',
      description: '',
      format: 'round_robin',
      timeControlId: '10+0',
      maxParticipants: 33,
      allowRegistration: true,
    });
    assert.equal(tooMany.ok, false);
    if (!tooMany.ok) assert.ok(tooMany.errors.maxParticipants);

    const nonInteger = validateCreateTournamentInput({
      name: 'Valid Name',
      description: '',
      format: 'round_robin',
      timeControlId: '10+0',
      maxParticipants: 4.5,
      allowRegistration: true,
    });
    assert.equal(nonInteger.ok, false);
  });

  it('creates tournament with empty participants and upcoming status when registration closed', () => {
    const created = createLocalTournament(
      {
        name: 'Закрытый турнир',
        description: '',
        format: 'round_robin',
        timeControlId: '10+5',
        maxParticipants: 4,
        allowRegistration: false,
      },
      'local-player',
      1700000000000,
      't-closed'
    );
    assert.equal(created.ok, true);
    if (!created.ok) return;
    assert.equal(created.tournament.status, 'upcoming');
    assert.equal(created.tournament.participants.length, 0);
    assert.equal(created.tournament.isLocal, true);
  });
});

describe('registration and lifecycle rules', () => {
  it('registers, prevents duplicates, enforces max capacity, and unregisters cleanly', () => {
    const created = createLocalTournament(
      {
        name: 'Mini Cup',
        description: '',
        format: 'round_robin',
        timeControlId: '3+0',
        maxParticipants: 2,
        allowRegistration: true,
      },
      'p-1',
      1700000000000,
      't-mini'
    );
    assert.equal(created.ok, true);
    if (!created.ok) return;

    const p = makeParticipants(3);
    const r1 = registerParticipant(created.tournament, p[0]);
    assert.equal(r1.ok, true);
    if (!r1.ok) return;

    const dup = registerParticipant(r1.tournament, p[0]);
    assert.equal(dup.ok, false);

    const r2 = registerParticipant(r1.tournament, p[1]);
    assert.equal(r2.ok, true);
    if (!r2.ok) return;

    const full = registerParticipant(r2.tournament, p[2]);
    assert.equal(full.ok, false);

    const unreg = unregisterParticipant(r2.tournament, p[0].id);
    assert.equal(unreg.ok, true);
    if (!unreg.ok) return;
    assert.equal(unreg.tournament.participants.length, 1);
    assert.equal(unreg.tournament.participants[0].seed, 1);
  });

  it('rejects starting with fewer than 2 real participants', () => {
    const t0 = makeTournamentWithPlayers('round_robin', 0, 't-0');
    const start0 = startTournament(t0);
    assert.equal(start0.ok, false);

    const t1 = makeTournamentWithPlayers('round_robin', 1, 't-1');
    const start1 = startTournament(t1);
    assert.equal(start1.ok, false);
    if (!start1.ok) {
      assert.match(start1.error, /минимум 2/);
    }
  });

  it('cancels active or registration tournament and blocks subsequent cancellation', () => {
    const t = makeTournamentWithPlayers('round_robin', 2, 't-cancel');
    const c1 = cancelTournament(t);
    assert.equal(c1.ok, true);
    if (!c1.ok) return;
    assert.equal(c1.tournament.status, 'cancelled');

    const c2 = cancelTournament(c1.tournament);
    assert.equal(c2.ok, false);
  });
});

describe('Round Robin generation and scoring', () => {
  for (const count of [2, 3, 4, 5]) {
    it(`generates valid unique pairings for ${count} participants`, () => {
      const players = makeParticipants(count);
      const rounds = generateRoundRobinRounds(players, `rr-${count}`);
      const expectedRounds = count % 2 === 0 ? count - 1 : count;
      assert.equal(rounds.length, expectedRounds);

      const seenPairs = new Set<string>();
      const byeCounts = new Map<string, number>();

      for (const round of rounds) {
        const playedInRound = new Set<string>();
        for (const match of round.matches) {
          if (match.isBye) {
            assert.equal(match.result, 'bye');
            assert.ok(match.whiteId);
            assert.equal(match.blackId, null);
            assert.equal(playedInRound.has(match.whiteId!), false);
            playedInRound.add(match.whiteId!);
            byeCounts.set(match.whiteId!, (byeCounts.get(match.whiteId!) ?? 0) + 1);
          } else {
            assert.ok(match.whiteId && match.blackId);
            assert.notEqual(match.whiteId, match.blackId);
            assert.equal(playedInRound.has(match.whiteId!), false);
            assert.equal(playedInRound.has(match.blackId!), false);
            playedInRound.add(match.whiteId!);
            playedInRound.add(match.blackId!);
            const pairKey = [match.whiteId!, match.blackId!].sort().join(':');
            assert.equal(seenPairs.has(pairKey), false, `Duplicate pairing ${pairKey}`);
            seenPairs.add(pairKey);
          }
        }
      }

      const expectedMatches = (count * (count - 1)) / 2;
      assert.equal(seenPairs.size, expectedMatches);
      if (count % 2 === 1) {
        for (const p of players) {
          assert.equal(byeCounts.get(p.id), 1);
        }
      } else {
        assert.equal(byeCounts.size, 0);
      }
    });
  }

  it('scores win (1), draw (0.5), loss (0), handles tied ranks, and completes tournament', () => {
    const t0 = makeTournamentWithPlayers('round_robin', 3, 'rr-score');
    const started = startTournament(t0, 1700000000000);
    assert.equal(started.ok, true);
    if (!started.ok) return;

    let t = started.tournament;
    const realMatches = t.rounds.flatMap((r) => r.matches.filter((m) => !m.isBye));
    assert.equal(realMatches.length, 3);

    // Every match ends in a draw -> all 3 tied at 1 point, rank 1
    for (const m of realMatches) {
      const res = recordMatchResult(t, m.id, 'draw');
      assert.equal(res.ok, true);
      if (res.ok) t = res.tournament;
    }

    assert.equal(t.status, 'completed');
    assert.equal(t.result?.championId, null);
    assert.equal(t.standings.length, 3);
    for (const row of t.standings) {
      assert.equal(row.points, 1);
      assert.equal(row.draws, 2);
      assert.equal(row.rank, 1);
    }

    // Direct check with win/loss/draw mix
    const tMix = makeTournamentWithPlayers('round_robin', 2, 'rr-win');
    const sMix = startTournament(tMix);
    assert.equal(sMix.ok, true);
    if (!sMix.ok) return;
    const match = sMix.tournament.rounds[0].matches[0];
    const rMix = recordMatchResult(sMix.tournament, match.id, 'white_win');
    assert.equal(rMix.ok, true);
    if (!rMix.ok) return;
    const standings = computeRoundRobinStandings(
      rMix.tournament.participants,
      rMix.tournament.rounds
    );
    assert.equal(standings[0].participantId, match.whiteId);
    assert.equal(standings[0].points, 1);
    assert.equal(standings[0].wins, 1);
    assert.equal(standings[1].points, 0);
    assert.equal(standings[1].losses, 1);
    assert.equal(rMix.tournament.result?.championId, match.whiteId);
  });
});

describe('Single Elimination bracket generation and progression', () => {
  for (const count of [2, 3, 4, 5, 8]) {
    it(`builds power-of-two bracket for ${count} participants with valid BYEs`, () => {
      const players = makeParticipants(count);
      const rounds = generateSingleEliminationRounds(players, `se-${count}`);
      const expectedRounds = Math.ceil(Math.log2(count));
      assert.equal(rounds.length, expectedRounds);
      assert.equal(rounds[rounds.length - 1].name, 'Финал');

      const byeMatches = rounds[0].matches.filter((m) => m.isBye);
      let bracketSize = 2;
      while (bracketSize < count) bracketSize *= 2;
      assert.equal(byeMatches.length, bracketSize - count);

      // Every BYE winner must be propagated into Round 2
      if (rounds.length > 1) {
        for (const bye of byeMatches) {
          assert.ok(bye.winnerId);
          assert.ok(bye.nextMatchId && bye.nextMatchSlot);
          const next = rounds[1].matches.find((m) => m.id === bye.nextMatchId);
          assert.ok(next);
          if (bye.nextMatchSlot === 'white') {
            assert.equal(next!.whiteId, bye.winnerId);
          } else {
            assert.equal(next!.blackId, bye.winnerId);
          }
        }
      }
    });
  }

  it('rejects draws, promotes winners across rounds, and declares champion', () => {
    const t0 = makeTournamentWithPlayers('single_elimination', 3, 'se-3-play');
    const started = startTournament(t0);
    assert.equal(started.ok, true);
    if (!started.ok) return;

    let t = started.tournament;
    // With 3 players: Round 1 has 1 BYE (p-1 -> final white) and 1 real match (p-2 vs p-3)
    const r1Real = t.rounds[0].matches.find((m) => !m.isBye);
    assert.ok(r1Real);

    // Draw rejected in elimination
    const drawRes = recordMatchResult(t, r1Real!.id, 'draw');
    assert.equal(drawRes.ok, false);

    // Cannot record final before both players exist
    const finalMatch = t.rounds[1].matches[0];
    const premature = recordMatchResult(t, finalMatch.id, 'white_win');
    assert.equal(premature.ok, false);

    // Play semifinal
    const semiRes = recordMatchResult(t, r1Real!.id, 'black_win');
    assert.equal(semiRes.ok, true);
    if (!semiRes.ok) return;
    t = semiRes.tournament;
    assert.equal(t.status, 'in_progress');

    // Winner of semi cannot be recorded twice
    const replay = recordMatchResult(t, r1Real!.id, 'white_win');
    assert.equal(replay.ok, false);

    // Final now has both players -> resolve it
    const updatedFinal = t.rounds[1].matches[0];
    assert.ok(updatedFinal.whiteId && updatedFinal.blackId);
    const finRes = recordMatchResult(t, updatedFinal.id, 'white_win');
    assert.equal(finRes.ok, true);
    if (!finRes.ok) return;

    assert.equal(finRes.tournament.status, 'completed');
    assert.equal(finRes.tournament.result?.championId, updatedFinal.whiteId);
  });
});

describe('tournament filtering', () => {
  it('filters by status, mine, and format accurately', () => {
    const tReg = makeTournamentWithPlayers('round_robin', 1, 'f-reg');
    const tUp = createLocalTournament(
      {
        name: 'Upcoming SE',
        description: '',
        format: 'single_elimination',
        timeControlId: '3+0',
        maxParticipants: 4,
        allowRegistration: false,
      },
      'other-user',
      1700000000000,
      'f-up'
    );
    assert.equal(tUp.ok, true);
    if (!tUp.ok) return;

    const all = [tReg, tUp.tournament];
    assert.equal(filterTournaments(all, 'all', 'all', 'p-1').length, 2);
    assert.equal(filterTournaments(all, 'registration', 'all', 'p-1').length, 1);
    assert.equal(filterTournaments(all, 'upcoming', 'all', 'p-1').length, 1);
    assert.equal(filterTournaments(all, 'mine', 'all', 'p-1').length, 1);
    assert.equal(
      filterTournaments(all, 'all', 'single_elimination', 'p-1').length,
      1
    );
  });
});

describe('tournament storage persistence and error safety', () => {
  it('saves, loads, deduplicates IDs, recomputes standings, and leaves unrelated keys intact', () => {
    const storage = makeMemoryStorage({
      'chessium.rating.v1': '{"keep":"rating"}',
      'chessium.profile.v1': '{"keep":"profile"}',
    });

    const t0 = makeTournamentWithPlayers('round_robin', 2, 'dup-id');
    const started = startTournament(t0);
    assert.equal(started.ok, true);
    if (!started.ok) return;
    const match = started.tournament.rounds[0].matches[0];
    const finished = recordMatchResult(started.tournament, match.id, 'white_win');
    assert.equal(finished.ok, true);
    if (!finished.ok) return;

    // Include duplicate tournament ID to verify dedupe
    const saved = saveTournaments(
      [finished.tournament, finished.tournament],
      1700000005000,
      storage
    );
    assert.equal(saved, true);

    const raw = JSON.parse(storage.getItem(TOURNAMENTS_STORAGE_KEY)!);
    assert.equal(raw.version, TOURNAMENTS_STORAGE_VERSION);
    assert.equal(raw.tournaments.length, 1);
    assert.equal(raw.tournaments[0].standings.length, 0); // omitted in storage

    const loaded = loadTournaments(storage);
    assert.equal(loaded.length, 1);
    assert.equal(loaded[0].standings.length, 2); // recomputed on load
    assert.equal(loaded[0].standings[0].points, 1);
    assert.equal(storage.getItem('chessium.rating.v1'), '{"keep":"rating"}');
    assert.equal(storage.getItem('chessium.profile.v1'), '{"keep":"profile"}');

    clearTournaments(storage);
    assert.equal(loadTournaments(storage).length, 0);
    assert.equal(storage.getItem('chessium.rating.v1'), '{"keep":"rating"}');
    assert.equal(storage.getItem('chessium.profile.v1'), '{"keep":"profile"}');
  });

  it('clears corrupted JSON or unknown version without touching other keys', () => {
    const corrupt = makeMemoryStorage({
      [TOURNAMENTS_STORAGE_KEY]: '{not valid json',
      'chessium.profile.v1': 'ok',
    });
    assert.deepEqual(loadTournaments(corrupt), []);
    assert.equal(corrupt.getItem(TOURNAMENTS_STORAGE_KEY), null);
    assert.equal(corrupt.getItem('chessium.profile.v1'), 'ok');

    const badVersion = makeMemoryStorage({
      [TOURNAMENTS_STORAGE_KEY]: JSON.stringify({version: 99, tournaments: []}),
      'chessium.rating.v1': 'ok',
    });
    assert.deepEqual(loadTournaments(badVersion), []);
    assert.equal(badVersion.getItem(TOURNAMENTS_STORAGE_KEY), null);
    assert.equal(badVersion.getItem('chessium.rating.v1'), 'ok');
  });

  it('handles QuotaExceededError, SecurityError, and null storage safely', () => {
    assert.equal(saveTournaments([], Date.now(), null), false);
    assert.deepEqual(loadTournaments(null), []);

    const quotaStorage: StorageLike = {
      getItem: () => null,
      setItem: () => {
        const err = new Error('Quota exceeded');
        err.name = 'QuotaExceededError';
        throw err;
      },
      removeItem: () => undefined,
    };
    assert.equal(saveTournaments([], Date.now(), quotaStorage), false);

    let removed = false;
    const securityStorage: StorageLike = {
      getItem: () => {
        const err = new Error('Blocked');
        err.name = 'SecurityError';
        throw err;
      },
      setItem: () => {
        throw new Error('Blocked');
      },
      removeItem: () => {
        removed = true;
      },
    };
    assert.deepEqual(loadTournaments(securityStorage), []);
    assert.equal(removed, false);
  });
});
