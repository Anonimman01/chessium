import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {resolveCanonicalUrl, resolveRouteSeo} from './routeSeo';

describe('routeSeo — metadata & canonical resolution', () => {
  it('returns Chessium UZ branded metadata for homepage and public sections', () => {
    const home = resolveRouteSeo('/');
    assert.ok(home.title.includes('Chessium UZ'));
    assert.ok(home.description.includes('Chessium UZ'));
    assert.ok(home.robots.startsWith('index, follow'));

    const play = resolveRouteSeo('/play?mode=blitz');
    assert.ok(play.title.includes('Chessium UZ'));
    assert.ok(play.robots.startsWith('index, follow'));

    const tournaments = resolveRouteSeo('/tournaments');
    assert.ok(tournaments.title.includes('турнир'));
    assert.ok(tournaments.robots.startsWith('index, follow'));
  });

  it('marks auth, settings, messages, and admin routes as noindex', () => {
    for (const path of ['/admin', '/login', '/register', '/settings', '/messages', '/profile']) {
      assert.equal(resolveRouteSeo(path).robots, 'noindex, nofollow');
    }
  });

  it('falls back to chessium-uz.vercel.app canonical origin outside browser', () => {
    assert.equal(resolveCanonicalUrl('/'), 'https://chessium-uz.vercel.app/');
    assert.equal(
      resolveCanonicalUrl('/tournaments'),
      'https://chessium-uz.vercel.app/tournaments'
    );
  });
});
