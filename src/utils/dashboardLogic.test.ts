import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HERO_SLIDES,
  ONLINE_PLAYERS,
  OnlinePlayer,
  RECENT_GAMES,
  filterOnlinePlayers,
  formatParticipantCount,
  toggleTournamentParticipation,
  nextHeroSlide,
} from './dashboardLogic';

const SAMPLE_PLAYERS: OnlinePlayer[] = [
  {id: 'p1', name: 'KnightRider', avatarUrl: 'knight', isOnline: true, isCrown: true},
  {id: 'p2', name: 'QueenGambit', avatarUrl: 'queen', isOnline: true},
  {id: 'p3', name: 'RookMaster', avatarUrl: 'rook', isOnline: false},
];

test('filterOnlinePlayers returns full list for empty or whitespace query', () => {
  assert.equal(filterOnlinePlayers(SAMPLE_PLAYERS, '').length, 3);
  assert.equal(filterOnlinePlayers(SAMPLE_PLAYERS, '   ').length, 3);
  assert.equal(filterOnlinePlayers(ONLINE_PLAYERS, '').length, 0);
});

test('filterOnlinePlayers matches case-insensitively', () => {
  const result = filterOnlinePlayers(SAMPLE_PLAYERS, 'knight');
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

test('shared demo arrays ONLINE_PLAYERS and RECENT_GAMES remain empty in production', () => {
  assert.equal(ONLINE_PLAYERS.length, 0);
  assert.equal(RECENT_GAMES.length, 0);
});

test('HERO_SLIDES defines 3 distinct slides with unique titles, subtitles, and primary actions', () => {
  assert.equal(HERO_SLIDES.length, 3);
  const titles = new Set(HERO_SLIDES.map((s) => s.titleTop));
  const subtitles = new Set(HERO_SLIDES.map((s) => s.subtitle));
  const targets = new Set(HERO_SLIDES.map((s) => s.primaryTarget));
  assert.equal(titles.size, 3);
  assert.equal(subtitles.size, 3);
  assert.equal(targets.size, 3);
});
