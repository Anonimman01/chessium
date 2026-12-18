import assert from 'node:assert/strict';
import {afterEach, describe, it} from 'node:test';
import {
  clearPushSubscriptionsForTesting,
  getPushServiceStatus,
  getPushSubscription,
  normalizePreferences,
  removePushSubscription,
  sanitizeInternalUrl,
  sendPushToUser,
  updatePushSubscriptionPreferences,
  upsertPushSubscription,
  validateAndNormalizeSubscription,
  validatePushEndpoint,
} from './pushService';
import {resolveAllowedCorsOrigin} from './pushRoutes';

afterEach(() => {
  clearPushSubscriptionsForTesting();
});

describe('pushService validation & subscription store', () => {
  it('generates valid VAPID public key without exposing private key in status', () => {
    const status = getPushServiceStatus();
    assert.ok(typeof status.publicKey === 'string' && status.publicKey.length > 40);
    assert.equal(status.activeSubscriptions, 0);
    assert.equal('privateKey' in status, false);
  });

  it('rejects insecure or private/loopback push endpoints (SSRF protection)', () => {
    assert.equal(validatePushEndpoint('http://fcm.googleapis.com/fcm/send/1').ok, false);
    assert.equal(validatePushEndpoint('https://localhost/push').ok, false);
    assert.equal(validatePushEndpoint('https://127.0.0.1/push').ok, false);
    assert.equal(validatePushEndpoint('https://192.168.1.10/push').ok, false);
    assert.equal(validatePushEndpoint('https://169.254.169.254/latest').ok, false);
    assert.equal(
      validatePushEndpoint('https://fcm.googleapis.com/fcm/send/abc123').ok,
      true
    );
  });

  it('validates keys, stores preferences, updates, and unsubscribes cleanly', () => {
    const invalid = validateAndNormalizeSubscription({
      endpoint: 'https://fcm.googleapis.com/fcm/send/abc123',
      keys: {p256dh: 'short', auth: 'ok'},
    });
    assert.equal(invalid.ok, false);

    const valid = validateAndNormalizeSubscription({
      endpoint: 'https://fcm.googleapis.com/fcm/send/abc123',
      expirationTime: null,
      keys: {
        p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
        auth: 'tBHItJI5svbpez7KI4CCXg',
      },
    });
    assert.equal(valid.ok, true);
    if (!valid.ok) return;

    const saved = upsertPushSubscription({
      subscription: valid.subscription,
      preferences: normalizePreferences({notifyGames: true, notifyTournaments: true}),
      userId: 'user-42',
    });
    assert.equal(saved.userId, 'user-42');
    assert.equal(saved.preferences.notifyTournaments, true);
    assert.equal(getPushSubscription(valid.subscription.endpoint)?.userId, 'user-42');

    const updated = updatePushSubscriptionPreferences(
      valid.subscription.endpoint,
      normalizePreferences({notifyGames: false, notifyPuzzles: true, notifyTournaments: false})
    );
    assert.equal(updated, true);
    assert.equal(
      getPushSubscription(valid.subscription.endpoint)?.preferences.notifyGames,
      false
    );

    assert.equal(removePushSubscription(valid.subscription.endpoint), true);
    assert.equal(getPushSubscription(valid.subscription.endpoint), null);
  });

  it('sanitizes notification click URLs to internal paths', () => {
    assert.equal(sanitizeInternalUrl('/messages'), '/messages');
    assert.equal(sanitizeInternalUrl('https://evil.example/phish'), '/');
    assert.equal(sanitizeInternalUrl('//evil.example'), '/');
    assert.equal(sanitizeInternalUrl('javascript:alert(1)'), '/');
  });

  it('respects userId and preferenceKey filtering when targeting push delivery', async () => {
    const valid = validateAndNormalizeSubscription({
      endpoint: 'https://fcm.googleapis.com/fcm/send/user-target',
      expirationTime: null,
      keys: {
        p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
        auth: 'tBHItJI5svbpez7KI4CCXg',
      },
    });
    assert.equal(valid.ok, true);
    if (!valid.ok) return;

    upsertPushSubscription({
      subscription: valid.subscription,
      preferences: normalizePreferences({notifyGames: false}),
      userId: 'user-target-1',
    });

    const skippedDueToPref = await sendPushToUser(
      'user-target-1',
      {title: 'Вызов', body: 'Тест'},
      'notifyGames'
    );
    assert.equal(skippedDueToPref.attempted, 0);

    const wrongUser = await sendPushToUser(
      'other-user',
      {title: 'Вызов', body: 'Тест'}
    );
    assert.equal(wrongUser.attempted, 0);
  });

  it('allows configured frontend origin for CORS and rejects untrusted origins', () => {
    assert.equal(
      resolveAllowedCorsOrigin('https://chessium-uz.vercel.app'),
      'https://chessium-uz.vercel.app'
    );
    assert.equal(resolveAllowedCorsOrigin('https://evil.example.com'), null);
    assert.equal(resolveAllowedCorsOrigin('*'), null);
  });
});
