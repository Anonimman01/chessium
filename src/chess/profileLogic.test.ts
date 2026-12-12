import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_AVATAR_URL,
  applyProfileUpdate,
  buildProfileRatingOverview,
  buildProfileStatsSummary,
  createDefaultProfile,
  getRecentRatedGames,
  validateProfileUpdate,
} from './profileLogic';
import {
  PROFILE_STORAGE_KEY,
  clearPlayerProfile,
  loadPlayerProfile,
  savePlayerProfile,
} from './profileStorage';
import {PROFILE_AVATAR_OPTIONS, PROFILE_CONSTRAINTS} from './profileTypes';
import {applyRatedGameResult, createEmptyRatingStore} from './ratingLogic';
import {StorageLike} from './localGameStorage';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

describe('profileLogic — defaults, validation & updates', () => {
  it('1. creates honest default profile without fake registration date or bio', () => {
    const profile = createDefaultProfile();
    assert.equal(profile.displayName, 'ChessPlayer');
    assert.equal(profile.username, 'chessplayer');
    assert.equal(profile.bio, '');
    assert.equal(profile.avatarUrl, DEFAULT_AVATAR_URL);
    assert.equal(profile.registeredAt, null);
    assert.equal(profile.updatedAt, null);
  });

  it('2. validates required fields, length limits, username format, and allowed avatars', () => {
    const emptyName = validateProfileUpdate({
      displayName: '  ',
      username: 'valid_user',
      bio: '',
      avatarUrl: DEFAULT_AVATAR_URL,
    });
    assert.equal(emptyName.ok, false);
    if (!emptyName.ok) assert.ok(emptyName.errors.displayName);

    const badUsername = validateProfileUpdate({
      displayName: 'Alex',
      username: 'игрок!',
      bio: '',
      avatarUrl: DEFAULT_AVATAR_URL,
    });
    assert.equal(badUsername.ok, false);
    if (!badUsername.ok) assert.ok(badUsername.errors.username);

    const longBio = validateProfileUpdate({
      displayName: 'Alex',
      username: 'alex_chess',
      bio: 'x'.repeat(PROFILE_CONSTRAINTS.bioMax + 1),
      avatarUrl: DEFAULT_AVATAR_URL,
    });
    assert.equal(longBio.ok, false);
    if (!longBio.ok) assert.ok(longBio.errors.bio);

    const badAvatar = validateProfileUpdate({
      displayName: 'Alex',
      username: 'alex_chess',
      bio: '',
      avatarUrl: 'https://evil.example/fake.png',
    });
    assert.equal(badAvatar.ok, false);
    if (!badAvatar.ok) assert.ok(badAvatar.errors.avatarUrl);
  });

  it('3. applies valid profile updates cleanly and strips leading @ on username', () => {
    const base = createDefaultProfile();
    const nowMs = Date.parse('2026-12-12T10:00:00.000Z');
    const updated = applyProfileUpdate(
      base,
      {
        displayName: '  Alexey  ',
        username: '@alex_99',
        bio: 'Люблю эндшпили',
        avatarUrl: PROFILE_AVATAR_OPTIONS[1].src,
      },
      nowMs
    );

    assert.equal(updated.ok, true);
    if (!updated.ok) return;

    assert.equal(updated.profile.displayName, 'Alexey');
    assert.equal(updated.profile.username, 'alex_99');
    assert.equal(updated.profile.bio, 'Люблю эндшпили');
    assert.equal(updated.profile.avatarUrl, PROFILE_AVATAR_OPTIONS[1].src);
    assert.equal(updated.profile.registeredAt, null);
    assert.equal(updated.profile.updatedAt, '2026-12-12T10:00:00.000Z');
  });
});

describe('profileLogic — Stage 5.3 rating & game integration', () => {
  it('4. reports unrated state for all 4 pools when rating store is empty', () => {
    const overview = buildProfileRatingOverview(createEmptyRatingStore());
    assert.equal(overview.length, 4);
    for (const pool of overview) {
      assert.equal(pool.hasRating, false);
      assert.equal(pool.currentRating, null);
      assert.equal(pool.gamesPlayed, 0);
    }

    const stats = buildProfileStatsSummary(createEmptyRatingStore(), 'all');
    assert.equal(stats.hasGames, false);
    assert.equal(stats.gamesPlayed, 0);
    assert.equal(getRecentRatedGames(createEmptyRatingStore()).length, 0);
  });

  it('5. reuses Stage 5.3 rating data to build overview, stats, streaks, and recent games', () => {
    let store = createEmptyRatingStore();
    const inputs = [
      {
        gameId: 'p-1',
        pool: 'rapid' as const,
        isCompleted: true,
        isRated: true,
        opponentId: 'o1',
        opponentUsername: 'Alpha',
        opponentRating: 1200,
        result: 'win' as const,
        playedAt: '2026-12-01T10:00:00.000Z',
      },
      {
        gameId: 'p-2',
        pool: 'blitz' as const,
        isCompleted: true,
        isRated: true,
        opponentId: 'o2',
        opponentUsername: 'Beta',
        opponentRating: 1200,
        result: 'win' as const,
        playedAt: '2026-12-05T10:00:00.000Z',
      },
      {
        gameId: 'p-3',
        pool: 'rapid' as const,
        isCompleted: true,
        isRated: true,
        opponentId: 'o3',
        opponentUsername: 'Gamma',
        opponentRating: 1216,
        result: 'loss' as const,
        playedAt: '2026-12-10T10:00:00.000Z',
      },
    ];

    for (const item of inputs) {
      const res = applyRatedGameResult(store, item);
      assert.equal(res.ok, true);
      if (res.ok) store = res.state;
    }

    const overview = buildProfileRatingOverview(store);
    const rapid = overview.find((p) => p.pool === 'rapid');
    const blitz = overview.find((p) => p.pool === 'blitz');
    const bullet = overview.find((p) => p.pool === 'bullet');

    assert.equal(rapid?.hasRating, true);
    assert.equal(rapid?.gamesPlayed, 2);
    assert.equal(rapid?.currentRating, store.profiles.rapid?.currentRating);

    assert.equal(blitz?.hasRating, true);
    assert.equal(blitz?.gamesPlayed, 1);
    assert.equal(blitz?.currentRating, 1216);

    assert.equal(bullet?.hasRating, false);
    assert.equal(bullet?.currentRating, null);

    const allStats = buildProfileStatsSummary(store, 'all');
    assert.equal(allStats.hasGames, true);
    assert.equal(allStats.gamesPlayed, 3);
    assert.equal(allStats.wins, 2);
    assert.equal(allStats.losses, 1);
    assert.equal(allStats.draws, 0);
    assert.equal(allStats.winRate, 67);
    assert.equal(allStats.currentWinStreak, 0);
    assert.equal(allStats.bestWinStreak, 2);

    const blitzStats = buildProfileStatsSummary(store, 'blitz');
    assert.equal(blitzStats.gamesPlayed, 1);
    assert.equal(blitzStats.currentWinStreak, 1);

    const recent = getRecentRatedGames(store, 2);
    assert.equal(recent.length, 2);
    assert.equal(recent[0].gameId, 'p-3');
    assert.equal(recent[1].gameId, 'p-2');
  });
});

describe('profileStorage — persistence & recovery', () => {
  it('6. saves and restores profile accurately after reload', () => {
    const storage = createMemoryStorage();
    const updated = applyProfileUpdate(createDefaultProfile(), {
      displayName: 'GrandTactician',
      username: 'tactician_01',
      bio: 'Тренирую тактику каждый день',
      avatarUrl: PROFILE_AVATAR_OPTIONS[2].src,
    });
    assert.equal(updated.ok, true);
    if (!updated.ok) return;

    assert.equal(savePlayerProfile(updated.profile, Date.now(), storage), true);
    assert.ok(storage.getItem(PROFILE_STORAGE_KEY));

    const loaded = loadPlayerProfile(storage);
    assert.equal(loaded.displayName, 'GrandTactician');
    assert.equal(loaded.username, 'tactician_01');
    assert.equal(loaded.bio, 'Тренирую тактику каждый день');
    assert.equal(loaded.avatarUrl, PROFILE_AVATAR_OPTIONS[2].src);
  });

  it('7. clears corrupted JSON or invalid avatar payloads and falls back safely', () => {
    const storage = createMemoryStorage();
    storage.setItem(PROFILE_STORAGE_KEY, '{broken');
    const fallback1 = loadPlayerProfile(storage);
    assert.deepEqual(fallback1, createDefaultProfile());
    assert.equal(storage.getItem(PROFILE_STORAGE_KEY), null);

    storage.setItem(
      PROFILE_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        savedAt: '2026-12-12T00:00:00.000Z',
        profile: {
          displayName: 'Valid',
          username: 'validuser',
          bio: '',
          avatarUrl: 'https://invalid.example/x.png',
          registeredAt: null,
          updatedAt: null,
        },
      })
    );
    const fallback2 = loadPlayerProfile(storage);
    assert.deepEqual(fallback2, createDefaultProfile());
    assert.equal(storage.getItem(PROFILE_STORAGE_KEY), null);

    clearPlayerProfile(storage);
  });

  it('8. returns false safely on QuotaExceededError without corrupting unrelated rating storage', () => {
    const ratingValue = '{"version":1,"savedAt":"2026-12-12T00:00:00.000Z","data":{"profiles":{},"history":[],"processedGameIds":[]}}';
    const map = new Map<string, string>([['chessium.rating.v1', ratingValue]]);
    const throwingStorage: StorageLike = {
      getItem: (key) => map.get(key) ?? null,
      setItem: () => {
        const err = new Error('QuotaExceededError');
        err.name = 'QuotaExceededError';
        throw err;
      },
      removeItem: (key) => {
        map.delete(key);
      },
    };

    const ok = savePlayerProfile(createDefaultProfile(), Date.now(), throwingStorage);
    assert.equal(ok, false);
    assert.equal(map.get('chessium.rating.v1'), ratingValue);
  });

  it('9. handles blocked storage (getItem throws) and null storage without throwing or calling removeItem', () => {
    let removeCalled = false;
    const blockedStorage: StorageLike = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('SecurityError');
      },
      removeItem: () => {
        removeCalled = true;
      },
    };

    assert.deepEqual(loadPlayerProfile(blockedStorage), createDefaultProfile());
    assert.equal(savePlayerProfile(createDefaultProfile(), Date.now(), blockedStorage), false);
    assert.equal(removeCalled, false);

    assert.deepEqual(loadPlayerProfile(null), createDefaultProfile());
    assert.equal(savePlayerProfile(createDefaultProfile(), Date.now(), null), false);
  });

  it('10. rejects unknown schema version without touching unrelated keys', () => {
    const ratingValue = '{"version":1,"ok":true}';
    const map = new Map<string, string>([
      [PROFILE_STORAGE_KEY, JSON.stringify({version: 99, profile: createDefaultProfile()})],
      ['chessium.rating.v1', ratingValue],
    ]);
    const storage: StorageLike = {
      getItem: (key) => map.get(key) ?? null,
      setItem: (key, value) => {
        map.set(key, value);
      },
      removeItem: (key) => {
        map.delete(key);
      },
    };

    assert.deepEqual(loadPlayerProfile(storage), createDefaultProfile());
    assert.equal(map.get(PROFILE_STORAGE_KEY), undefined);
    assert.equal(map.get('chessium.rating.v1'), ratingValue);
  });

  it('11. blocks javascript:, data:, and external avatar URLs in validate, save, and load', () => {
    const storage = createMemoryStorage();
    const badAvatars = [
      'javascript:alert(1)',
      'data:image/svg+xml,<svg></svg>',
      'https://external.example/avatar.png',
      'http://evil.example/x.jpg',
      '',
    ];

    for (const avatarUrl of badAvatars) {
      const val = validateProfileUpdate({
        displayName: 'Alex',
        username: 'alex_chess',
        bio: '',
        avatarUrl,
      });
      assert.equal(val.ok, false);

      const saved = savePlayerProfile(
        {...createDefaultProfile(), avatarUrl},
        Date.now(),
        storage
      );
      assert.equal(saved, false);
      assert.equal(storage.getItem(PROFILE_STORAGE_KEY), null);
    }
  });

  it('12. rejects malformed ISO timestamps on save and load', () => {
    const storage = createMemoryStorage();
    assert.equal(
      savePlayerProfile(
        {...createDefaultProfile(), registeredAt: 'not-a-date'},
        Date.now(),
        storage
      ),
      false
    );

    storage.setItem(
      PROFILE_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        savedAt: '2026-12-12T00:00:00.000Z',
        profile: {
          ...createDefaultProfile(),
          updatedAt: 'invalid-iso',
        },
      })
    );
    assert.deepEqual(loadPlayerProfile(storage), createDefaultProfile());
    assert.equal(storage.getItem(PROFILE_STORAGE_KEY), null);
  });
});
