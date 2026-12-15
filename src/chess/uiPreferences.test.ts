import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {
  DEFAULT_UI_PREFERENCES,
  PIECE_SET_OPTIONS,
  UI_PREFERENCES_KEY,
  loadUiPreferences,
  saveUiPreferences,
} from './uiPreferences';

describe('uiPreferences — pieceSet persistence and validation', () => {
  it('exposes staunton, minimal, and neo piece set options', () => {
    assert.deepEqual(
      PIECE_SET_OPTIONS.map((p) => p.id),
      ['staunton', 'minimal', 'neo']
    );
    assert.equal(DEFAULT_UI_PREFERENCES.pieceSet, 'staunton');
  });

  it('persists and falls back safely for invalid pieceSet values', () => {
    const store = new Map<string, string>();
    const fakeWindow = {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, val: string) => {
          store.set(key, val);
        },
      },
      dispatchEvent: () => true,
    };

    const prevWindow = (globalThis as {window?: unknown}).window;
    const prevEvent = (globalThis as {Event?: unknown}).Event;
    (globalThis as {window: unknown}).window = fakeWindow;
    (globalThis as {Event: unknown}).Event = class {
      type: string;
      constructor(type: string) {
        this.type = type;
      }
    };

    try {
      saveUiPreferences({...DEFAULT_UI_PREFERENCES, pieceSet: 'neo'});
      assert.equal(loadUiPreferences().pieceSet, 'neo');

      store.set(UI_PREFERENCES_KEY, JSON.stringify({pieceSet: 'invalid-set'}));
      assert.equal(loadUiPreferences().pieceSet, 'staunton');
    } finally {
      (globalThis as {window?: unknown}).window = prevWindow;
      (globalThis as {Event?: unknown}).Event = prevEvent;
    }
  });
});
