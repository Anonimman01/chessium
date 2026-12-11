import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ONLINE_PLAYERS,
  filterOnlinePlayers,
  formatParticipantCount,
  toggleTournamentParticipation,
  nextHeroSlide,
} from './dashboardLogic';

test('filterOnlinePlayers returns full list for empty or whitespace query', () => {
  assert.equal(filterOnlinePlayers(ONLINE_PLAYERS, '').length, 5);
  assert.equal(filterOnlinePlayers(ONLINE_PLAYERS, '   ').length, 5);
});

test('filterOnlinePlayers matches case-insensitively', () => {
  const result = filterOnlinePlayers(ONLINE_PLAYERS, 'knight');
  assert.equal(result.length, 1);
  assert.equal(result[0].name, 'KnightRider');
});

test('formatParticipantCount inserts space thousands separator', () => {
  assert.equal(formatParticipantCount(1246), '1 246');
  assert.equal(formatParticipantCount(842), '842');
});

test('toggleTournamentParticipation updates joined flag and participant count', () => {
  const joined = toggleTournamentParticipation(false, 1246);
  assert.deepEqual(joined, {joined: true, count: 1247});

  const left = toggleTournamentParticipation(true, 1246);
  assert.deepEqual(left, {joined: false, count: 1246});
});

test('nextHeroSlide cycles safely across slide indices', () => {
  assert.equal(nextHeroSlide(0, 3), 1);
  assert.equal(nextHeroSlide(2, 3), 0);
  assert.equal(nextHeroSlide(0, 0), 0);
});
