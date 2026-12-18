import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {TOURNAMENT_TIME_CONTROLS, type Tournament} from '../chess';
import {
  detectTournamentNotificationEvents,
  sanitizeInternalActionUrl,
} from './notificationCenter';
import {
  resolvePushApiBaseOrigin,
  resolvePushApiUrl,
} from './pushNotifications';

function makeTournament(overrides: Partial<Tournament> = {}): Tournament {
  return {
    id: 'trn-1',
    name: 'Вечерний Арена-кубок',
    description: '',
    format: 'round_robin',
    timeControl: TOURNAMENT_TIME_CONTROLS[2],
    maxParticipants: 16,
    allowRegistration: false,
    status: 'in_progress',
    participants: [
      {
        id: 'user-a',
        username: 'amir',
        displayName: 'Амир',
        avatarUrl: '',
        joinedAt: '2026-12-18T11:00:00.000Z',
        seed: 1,
      },
      {
        id: 'user-b',
        username: 'timur',
        displayName: 'Тимур',
        avatarUrl: '',
        joinedAt: '2026-12-18T11:05:00.000Z',
        seed: 2,
      },
    ],
    rounds: [
      {
        roundNumber: 1,
        name: 'Тур 1',
        matches: [
          {
            id: 'm-1',
            roundNumber: 1,
            matchIndex: 0,
            whiteId: 'user-a',
            blackId: 'user-b',
            isBye: false,
            result: null,
            winnerId: null,
            pgn: null,
            playedAt: null,
            nextMatchId: null,
            nextMatchSlot: null,
          },
        ],
      },
    ],
    standings: [],
    result: null,
    createdAt: '2026-12-18T10:00:00.000Z',
    startedAt: '2026-12-18T12:00:00.000Z',
    completedAt: null,
    createdBy: 'admin-1',
    isLocal: false,
    ...overrides,
  };
}

describe('notificationCenter — tournament event detection & URL safety', () => {
  it('sanitizes internal action URLs and blocks external/protocol-relative targets', () => {
    assert.equal(sanitizeInternalActionUrl('/play?room=AB12CD'), '/play?room=AB12CD');
    assert.equal(sanitizeInternalActionUrl('  /tournaments?id=trn-1  '), '/tournaments?id=trn-1');
    assert.equal(sanitizeInternalActionUrl('//evil.example/steal'), undefined);
    assert.equal(sanitizeInternalActionUrl('https://evil.example'), undefined);
    assert.equal(sanitizeInternalActionUrl('javascript:alert(1)'), undefined);
  });

  it('detects active tournament pairings and completed standings for participants', () => {
    const nowMs = Date.parse('2026-12-18T13:00:00.000Z');
    const activeTournament = makeTournament();

    const firstPass = detectTournamentNotificationEvents({
      prevById: new Map(),
      nextTournaments: [activeTournament],
      currentUserId: 'user-a',
      seenKeys: new Set(),
      nowMs,
    });

    assert.equal(firstPass.length, 1);
    assert.equal(firstPass[0]?.eventKey, 'match_ready:trn-1:m-1');
    assert.equal(firstPass[0]?.notification.kind, 'tournament_match');
    assert.ok(firstPass[0]?.notification.body.includes('Тимур'));
    assert.equal(
      firstPass[0]?.notification.actionUrl,
      '/play?tournament=trn-1&match=m-1'
    );

    // Already-seen keys are suppressed on subsequent polls
    const repeatPass = detectTournamentNotificationEvents({
      prevById: new Map([[activeTournament.id, activeTournament]]),
      nextTournaments: [activeTournament],
      currentUserId: 'user-a',
      seenKeys: new Set(['match_ready:trn-1:m-1']),
      nowMs,
    });
    assert.equal(repeatPass.length, 0);

    // Transition to completed triggers final tournament standings notification
    const completedTournament = makeTournament({
      status: 'completed',
      completedAt: '2026-12-18T12:55:00.000Z',
      rounds: [
        {
          roundNumber: 1,
          name: 'Тур 1',
          matches: [
            {
              id: 'm-1',
              roundNumber: 1,
              matchIndex: 0,
              whiteId: 'user-a',
              blackId: 'user-b',
              isBye: false,
              result: 'white_win',
              winnerId: 'user-a',
              pgn: '1. e4 e5',
              playedAt: '2026-12-18T12:50:00.000Z',
              nextMatchId: null,
              nextMatchSlot: null,
            },
          ],
        },
      ],
      standings: [
        {
          rank: 1,
          participantId: 'user-a',
          displayName: 'Амир',
          username: 'amir',
          avatarUrl: '',
          points: 3,
          wins: 3,
          draws: 0,
          losses: 0,
          gamesPlayed: 3,
        },
      ],
      result: {
        championId: 'user-a',
        championName: 'Амир',
        completedAt: '2026-12-18T12:55:00.000Z',
      },
    });

    const completedPass = detectTournamentNotificationEvents({
      prevById: new Map([[activeTournament.id, activeTournament]]),
      nextTournaments: [completedTournament],
      currentUserId: 'user-a',
      seenKeys: new Set(['match_ready:trn-1:m-1']),
      nowMs,
    });

    assert.equal(completedPass.length, 1);
    assert.equal(completedPass[0]?.notification.kind, 'tournament_result');
    assert.ok(completedPass[0]?.notification.body.includes('1-е место'));
    assert.equal(completedPass[0]?.notification.actionUrl, '/tournaments?id=trn-1');

    // Non-participants do not receive participant-only alerts
    const outsiderPass = detectTournamentNotificationEvents({
      prevById: new Map(),
      nextTournaments: [completedTournament],
      currentUserId: 'outsider-user',
      seenKeys: new Set(),
      nowMs,
    });
    assert.equal(outsiderPass.length, 0);
  });
});

describe('pushNotifications — cross-origin game server URL resolution', () => {
  it('normalizes ws/wss game server URLs to http/https origins for push API calls', () => {
    assert.equal(
      resolvePushApiBaseOrigin('wss://game.chessium.example/socket'),
      'https://game.chessium.example'
    );
    assert.equal(
      resolvePushApiBaseOrigin('ws://localhost:4001'),
      'http://localhost:4001'
    );
    assert.equal(
      resolvePushApiUrl('/api/push/subscribe', 'wss://oracle.example.com/ws'),
      'https://oracle.example.com/api/push/subscribe'
    );
    assert.equal(
      resolvePushApiUrl('/api/push/subscribe', ''),
      '/api/push/subscribe'
    );
  });
});
