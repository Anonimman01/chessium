import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MOBILE_MORE_NAV_ITEMS,
  MOBILE_PRIMARY_NAV_ITEMS,
  ROUTE_META_LIST,
  SIDEBAR_SECTIONS,
  getRouteMeta,
  isMoreMenuRoute,
  resolveTopBarRouteMeta,
} from './navigation';

test('getRouteMeta resolves all 10 routes including query strings and fallback', () => {
  assert.equal(getRouteMeta('/').title, 'Главная');
  assert.equal(getRouteMeta('/play?mode=blitz').title, 'Новая партия');
  assert.equal(getRouteMeta('/learn').title, 'Обучение');
  assert.equal(getRouteMeta('/puzzles').title, 'Тактические задачи');
  assert.equal(getRouteMeta('/tournaments').title, 'Турниры');
  assert.equal(getRouteMeta('/rating').title, 'Рейтинг');
  assert.equal(getRouteMeta('/analysis?game=g1').title, 'Анализ партий');
  assert.equal(getRouteMeta('/friends').title, 'Игроки и друзья');
  assert.equal(getRouteMeta('/messages').title, 'Сообщения');
  assert.equal(getRouteMeta('/settings').title, 'Настройки');
  assert.equal(getRouteMeta('/unknown').path, '/');
});

test('resolveTopBarRouteMeta distinguishes /profile and unknown routes cleanly', () => {
  const home = resolveTopBarRouteMeta('/');
  assert.equal(home.isNotFound, false);
  assert.equal(home.title, 'Главная');

  const profile = resolveTopBarRouteMeta('/profile');
  assert.equal(profile.isNotFound, false);
  assert.equal(profile.title, 'Профиль игрока');

  const login = resolveTopBarRouteMeta('/login');
  assert.equal(login.isNotFound, false);
  assert.equal(login.title, 'Вход');

  const register = resolveTopBarRouteMeta('/register');
  assert.equal(register.isNotFound, false);
  assert.equal(register.title, 'Регистрация');

  const forgot = resolveTopBarRouteMeta('/forgot-password');
  assert.equal(forgot.isNotFound, false);
  assert.equal(forgot.title, 'Восстановление пароля');

  const reset = resolveTopBarRouteMeta('/reset-password');
  assert.equal(reset.isNotFound, false);
  assert.equal(reset.title, 'Новый пароль');

  const unknown = resolveTopBarRouteMeta('/some-missing-page');
  assert.equal(unknown.isNotFound, true);
  assert.equal(unknown.title, 'Страница не найдена');
  assert.equal(unknown.path, '/some-missing-page');
});

test('isMoreMenuRoute returns true only for secondary routes housed in More Menu', () => {
  assert.equal(isMoreMenuRoute('/'), false);
  assert.equal(isMoreMenuRoute('/play'), false);
  assert.equal(isMoreMenuRoute('/puzzles'), false);
  assert.equal(isMoreMenuRoute('/tournaments'), false);

  assert.equal(isMoreMenuRoute('/learn'), true);
  assert.equal(isMoreMenuRoute('/rating'), true);
  assert.equal(isMoreMenuRoute('/analysis?game=g1'), true);
  assert.equal(isMoreMenuRoute('/friends'), true);
  assert.equal(isMoreMenuRoute('/messages'), true);
  assert.equal(isMoreMenuRoute('/settings'), true);
});

test('mobile navigation covers all 10 routes without duplication', () => {
  const primaryPaths = MOBILE_PRIMARY_NAV_ITEMS.map((item) => item.path);
  const morePaths = MOBILE_MORE_NAV_ITEMS.map((item) => item.path);
  const combined = [...primaryPaths, ...morePaths];

  assert.equal(primaryPaths.length, 4);
  assert.equal(morePaths.length, 6);
  assert.equal(new Set(combined).size, 10);

  for (const meta of ROUTE_META_LIST) {
    assert.ok(combined.includes(meta.path), `Missing route ${meta.path} in mobile navigation`);
  }
});

test('sidebar sections include all 10 unique routes in logical groups', () => {
  const sidebarPaths = SIDEBAR_SECTIONS.flatMap((section) => section.items.map((item) => item.path));
  assert.equal(sidebarPaths.length, 10);
  assert.equal(new Set(sidebarPaths).size, 10);
});
