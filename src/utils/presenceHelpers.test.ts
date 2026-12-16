import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {
  AdminUserPresenceRecord,
  LiveWsUserPresence,
  filterMergedPresenceUsers,
  formatLiveWsActivityLabel,
  formatRelativeLastSeen,
  isUserOnlineByLastSeen,
  mergeLivePresenceSources,
  mergeUsersWithLivePresence,
} from './presenceHelpers';

describe('presenceHelpers', () => {
  const nowMs = Date.parse('2026-12-16T12:00:00.000Z');

  it('classifies online status accurately using 3-minute threshold', () => {
    assert.equal(isUserOnlineByLastSeen('2026-12-16T11:58:00.000Z', nowMs), true);
    assert.equal(isUserOnlineByLastSeen('2026-12-16T11:57:00.000Z', nowMs), true);
    assert.equal(isUserOnlineByLastSeen('2026-12-16T11:56:59.000Z', nowMs), false);
    assert.equal(isUserOnlineByLastSeen(null, nowMs), false);
  });

  it('formats Russian relative timestamps clearly', () => {
    assert.equal(formatRelativeLastSeen('2026-12-16T11:59:10.000Z', nowMs), 'Сейчас в сети');
    assert.equal(formatRelativeLastSeen('2026-12-16T11:45:00.000Z', nowMs), '15 минут назад');
    assert.equal(formatRelativeLastSeen('2026-12-16T09:00:00.000Z', nowMs), '3 часа назад');
    assert.equal(formatRelativeLastSeen('2026-12-14T12:00:00.000Z', nowMs), '2 дня назад');
    assert.equal(formatRelativeLastSeen(null, nowMs), 'Нет данных об активности');
  });

  it('merges DB profiles with live WebSocket activity and sorts online users first', () => {
    const dbUsers: AdminUserPresenceRecord[] = [
      {
        id: 'u-offline',
        username: 'old_player',
        displayName: 'Старый Игрок',
        avatarUrl: null,
        role: 'user',
        lastSeenAt: '2026-12-10T10:00:00.000Z',
        createdAt: '2026-12-01T10:00:00.000Z',
      },
      {
        id: 'u-site-online',
        username: 'browser_user',
        displayName: 'На Сайте',
        avatarUrl: null,
        role: 'admin',
        lastSeenAt: '2026-12-16T11:59:00.000Z',
        createdAt: '2026-12-01T10:00:00.000Z',
      },
      {
        id: 'u-in-game',
        username: 'blitz_pro',
        displayName: 'Блиц Про',
        avatarUrl: null,
        role: 'user',
        lastSeenAt: '2026-12-16T11:40:00.000Z',
        createdAt: '2026-12-01T10:00:00.000Z',
      },
    ];

    const liveWs: LiveWsUserPresence[] = [
      {
        userId: 'u-in-game',
        username: 'blitz_pro',
        activity: 'in_game',
        timeControl: '3+0',
        roomId: 'ABC123',
        connectionsCount: 1,
      },
    ];

    const merged = mergeUsersWithLivePresence(dbUsers, liveWs, nowMs);
    assert.equal(merged.length, 3);
    assert.equal(merged[0].id, 'u-in-game');
    assert.equal(merged[0].isOnline, true);
    assert.equal(merged[0].activityLabel, 'Играет партию (3+0)');
    assert.equal(merged[0].lastSeenRelative, 'Сейчас в сети');

    assert.equal(merged[1].id, 'u-site-online');
    assert.equal(merged[1].isOnline, true);
    assert.equal(merged[1].activityLabel, 'В сети на сайте');

    assert.equal(merged[2].id, 'u-offline');
    assert.equal(merged[2].isOnline, false);
    assert.equal(merged[2].isRecentlyActive24h, false);

    assert.equal(filterMergedPresenceUsers(merged, '', 'online').length, 2);
    assert.equal(filterMergedPresenceUsers(merged, '', 'offline').length, 1);
    assert.equal(filterMergedPresenceUsers(merged, '@blitz', 'all').length, 1);
  });

  it('combines Realtime site presence and WebSocket match presence without losing specific activity', () => {
    const realtime: LiveWsUserPresence[] = [
      {
        userId: 'u-1',
        username: 'Michael',
        activity: 'online',
        roomId: 'realtime-site',
        connectionsCount: 1,
      },
      {
        userId: 'u-2',
        username: 'Developer',
        activity: 'in_game',
        roomId: 'realtime-site',
        connectionsCount: 1,
      },
    ];
    const ws: LiveWsUserPresence[] = [
      {
        userId: 'u-2',
        username: 'Developer',
        activity: 'in_game',
        timeControl: '5+0',
        roomId: 'ROOM99',
        connectionsCount: 1,
      },
    ];

    const combined = mergeLivePresenceSources(ws, realtime);
    assert.equal(combined.length, 2);
    const michael = combined.find((u) => u.userId === 'u-1');
    const dev = combined.find((u) => u.userId === 'u-2');
    assert.ok(michael);
    assert.ok(dev);
    assert.equal(formatLiveWsActivityLabel(michael), 'В сети на сайте');
    assert.equal(formatLiveWsActivityLabel(dev), 'Играет партию (5+0)');
  });
});

