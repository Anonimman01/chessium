import test from 'node:test';
import assert from 'node:assert/strict';
import {StorageLike} from './localGameStorage';
import {
  SETTINGS_STORAGE_KEY,
  SETTINGS_STORAGE_VERSION,
  clearSettings,
  createDefaultSettings,
  loadSettings,
  saveSettings,
  updateSettings,
} from './settingsStorage';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike & {
  store: Record<string, string>;
} {
  const store: Record<string, string> = {...initial};
  return {
    store,
    getItem: (key) => (key in store ? store[key] : null),
    setItem: (key, value) => {
      store[key] = value;
    },
    removeItem: (key) => {
      delete store[key];
    },
  };
}

test('settingsStorage — returns defaults on empty or null storage', () => {
  const defaults = createDefaultSettings();
  assert.deepEqual(defaults, {
    boardTheme: 'emerald-classic',
    soundEnabled: true,
    showLegalMoves: true,
    confirmMove: false,
  });

  assert.deepEqual(loadSettings(null), defaults);

  const mem = createMemoryStorage();
  assert.deepEqual(loadSettings(mem), defaults);
});

test('settingsStorage — saves, reloads, and performs partial updates without touching other keys', () => {
  const mem = createMemoryStorage({'other.key': 'keep-me'});

  const ok = saveSettings(
    {
      boardTheme: 'dark-graphite',
      soundEnabled: false,
      showLegalMoves: false,
      confirmMove: true,
    },
    1_700_000_000_000,
    mem
  );
  assert.equal(ok, true);
  assert.equal(mem.store['other.key'], 'keep-me');

  const envelope = JSON.parse(mem.store[SETTINGS_STORAGE_KEY]);
  assert.equal(envelope.version, SETTINGS_STORAGE_VERSION);
  assert.equal(typeof envelope.savedAt, 'string');

  const loaded = loadSettings(mem);
  assert.deepEqual(loaded, {
    boardTheme: 'dark-graphite',
    soundEnabled: false,
    showLegalMoves: false,
    confirmMove: true,
  });

  const updated = updateSettings({soundEnabled: true}, 1_700_000_001_000, mem);
  assert.equal(updated.ok, true);
  assert.deepEqual(updated.settings, {
    boardTheme: 'dark-graphite',
    soundEnabled: true,
    showLegalMoves: false,
    confirmMove: true,
  });
  assert.deepEqual(loadSettings(mem), updated.settings);
});

test('settingsStorage — clears corrupted JSON, wrong version, or invalid fields and restores defaults', () => {
  const corrupted = createMemoryStorage({
    [SETTINGS_STORAGE_KEY]: '{not-json',
    'other.key': 'safe',
  });
  assert.deepEqual(loadSettings(corrupted), createDefaultSettings());
  assert.equal(SETTINGS_STORAGE_KEY in corrupted.store, false);
  assert.equal(corrupted.store['other.key'], 'safe');

  const wrongVersion = createMemoryStorage({
    [SETTINGS_STORAGE_KEY]: JSON.stringify({
      version: 99,
      savedAt: new Date().toISOString(),
      settings: createDefaultSettings(),
    }),
  });
  assert.deepEqual(loadSettings(wrongVersion), createDefaultSettings());
  assert.equal(SETTINGS_STORAGE_KEY in wrongVersion.store, false);

  const badFields = createMemoryStorage({
    [SETTINGS_STORAGE_KEY]: JSON.stringify({
      version: SETTINGS_STORAGE_VERSION,
      savedAt: new Date().toISOString(),
      settings: {
        boardTheme: 'neon-pink',
        soundEnabled: 'yes',
        showLegalMoves: true,
        confirmMove: false,
      },
    }),
  });
  assert.deepEqual(loadSettings(badFields), createDefaultSettings());
  assert.equal(SETTINGS_STORAGE_KEY in badFields.store, false);
});

test('settingsStorage — handles QuotaExceededError, SecurityError, and clearSettings safely', () => {
  const throwingStorage: StorageLike = {
    getItem: () => {
      throw new Error('SecurityError');
    },
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
    removeItem: () => {
      throw new Error('SecurityError');
    },
  };

  assert.deepEqual(loadSettings(throwingStorage), createDefaultSettings());
  assert.equal(saveSettings(createDefaultSettings(), Date.now(), throwingStorage), false);
  const upd = updateSettings({confirmMove: true}, Date.now(), throwingStorage);
  assert.equal(upd.ok, false);
  assert.deepEqual(upd.settings, createDefaultSettings());
  clearSettings(throwingStorage);

  const mem = createMemoryStorage();
  saveSettings(
    {
      boardTheme: 'dark-graphite',
      soundEnabled: false,
      showLegalMoves: true,
      confirmMove: true,
    },
    Date.now(),
    mem
  );
  clearSettings(mem);
  assert.deepEqual(loadSettings(mem), createDefaultSettings());
});

test('settingsStorage — supports walnut-wood, ocean-blue, and classic-brown board themes', () => {
  const mem = createMemoryStorage();
  for (const boardTheme of ['walnut-wood', 'ocean-blue', 'classic-brown'] as const) {
    const res = updateSettings({boardTheme}, 1_700_000_005_000, mem);
    assert.equal(res.ok, true);
    assert.equal(res.settings.boardTheme, boardTheme);
    assert.equal(loadSettings(mem).boardTheme, boardTheme);
  }
});

