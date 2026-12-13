import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {PROFILE_AVATAR_OPTIONS} from '../../chess';
import {translateAuthError} from './authErrors';
import {
  isValidCloudAvatarUrl,
  mapProfileRowToPlayerProfile,
  sanitizeAvatarUrlForDisplay,
  validateCloudProfileUpdate,
  validateEmail,
  validatePassword,
  validateSignUpInput,
  validateUsername,
} from './authValidation';
import {validateSupabaseConfig} from './client';

describe('supabase client config validation', () => {
  it('rejects missing env vars and secret keys cleanly', () => {
    const missing = validateSupabaseConfig('', '');
    assert.equal(missing.ok, false);

    const secret = validateSupabaseConfig(
      'https://example.supabase.co',
      'sb_secret_not_allowed'
    );
    assert.equal(secret.ok, false);

    const insecure = validateSupabaseConfig(
      'http://example.supabase.co',
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.test'
    );
    assert.equal(insecure.ok, false);

    const valid = validateSupabaseConfig(
      'https://project-ref.supabase.co/',
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.anon'
    );
    assert.equal(valid.ok, true);
    if (valid.ok) {
      assert.equal(valid.url, 'https://project-ref.supabase.co');
    }
  });
});

describe('authValidation — registration, credentials, and cloud profile', () => {
  it('validates email, username, and password complexity rules', () => {
    assert.equal(validateEmail('user@example.com'), null);
    assert.ok(validateEmail('not-an-email'));

    assert.equal(validateUsername('Grand_Knight-1'), null);
    assert.equal(validateUsername('@alex_99'), null);
    assert.ok(validateUsername('ab'));
    assert.ok(validateUsername('bad user!'));

    assert.equal(validatePassword('Chess2026'), null);
    assert.ok(validatePassword('short1'));
    assert.ok(validatePassword('onlyletters'));
    assert.ok(validatePassword('12345678'));
  });

  it('normalizes valid signUp input and detects mismatched passwords', () => {
    const mismatch = validateSignUpInput({
      email: 'Player@Example.COM ',
      username: '@Chess_Hero',
      displayName: '  Alex ',
      password: 'Password123',
      passwordConfirmation: 'Password124',
    });
    assert.equal(mismatch.ok, false);
    if (!mismatch.ok) {
      assert.ok(mismatch.errors.passwordConfirmation);
    }

    const ok = validateSignUpInput({
      email: ' Player@Example.COM ',
      username: '@Chess_Hero',
      displayName: '  Alex  ',
      password: 'Password123',
      passwordConfirmation: 'Password123',
    });
    assert.equal(ok.ok, true);
    if (ok.ok) {
      assert.equal(ok.normalized.email, 'player@example.com');
      assert.equal(ok.normalized.username, 'Chess_Hero');
      assert.equal(ok.normalized.displayName, 'Alex');
    }
  });

  it('accepts Chessium preset and https Storage avatars while blocking unsafe schemes', () => {
    assert.equal(isValidCloudAvatarUrl(PROFILE_AVATAR_OPTIONS[0].src), true);
    assert.equal(
      isValidCloudAvatarUrl('https://xyz.supabase.co/storage/v1/object/public/avatars/u1/avatar.png'),
      true
    );
    assert.equal(isValidCloudAvatarUrl('javascript:alert(1)'), false);
    assert.equal(isValidCloudAvatarUrl('data:text/html,<script>'), false);
    assert.equal(isValidCloudAvatarUrl('http://insecure.example/a.png'), false);

    assert.equal(
      sanitizeAvatarUrlForDisplay('javascript:alert(1)'),
      PROFILE_AVATAR_OPTIONS[0].src
    );

    const cloudUpdate = validateCloudProfileUpdate({
      displayName: 'GrandMaster',
      username: 'grand_master',
      bio: 'Играю в блиц и рапид',
      avatarUrl: 'https://xyz.supabase.co/storage/v1/object/public/avatars/u1/avatar.webp',
    });
    assert.equal(cloudUpdate.ok, true);
  });

  it('maps ProfileRow to PlayerProfile safely', () => {
    const mapped = mapProfileRowToPlayerProfile({
      id: 'user-uuid',
      username: 'tactician',
      display_name: 'Tactician',
      bio: 'Endgames',
      avatar_url: null,
      role: 'user',
      preferences: {},
      last_seen_at: null,
      created_at: '2026-12-13T00:00:00.000Z',
      updated_at: '2026-12-13T01:00:00.000Z',
    });
    assert.equal(mapped.displayName, 'Tactician');
    assert.equal(mapped.username, 'tactician');
    assert.equal(mapped.avatarUrl, PROFILE_AVATAR_OPTIONS[0].src);
    assert.equal(mapped.registeredAt, '2026-12-13T00:00:00.000Z');
  });
});

describe('authErrors — safe Russian error translation', () => {
  it('translates auth, Postgres unique constraint, rate limit, and network errors without leaking raw internals', () => {
    assert.equal(
      translateAuthError({code: 'invalid_credentials', message: 'Invalid login credentials'}),
      'Неверный email или пароль.'
    );
    assert.equal(
      translateAuthError({code: '23505', message: 'duplicate key value violates unique constraint "profiles_username_lower_uidx"'}),
      'Этот username уже занят. Выберите другой.'
    );
    assert.equal(
      translateAuthError({message: 'User already registered'}),
      'Аккаунт с таким email уже зарегистрирован.'
    );
    assert.equal(
      translateAuthError({message: 'Email not confirmed'}),
      'Подтвердите email по ссылке из письма, прежде чем войти в аккаунт.'
    );
    assert.equal(
      translateAuthError({status: 429, message: 'Too many requests'}),
      'Слишком много запросов. Подождите немного и повторите попытку.'
    );
    assert.equal(
      translateAuthError(new TypeError('Failed to fetch')),
      'Не удалось подключиться к серверу. Проверьте интернет-соединение и попробуйте снова.'
    );

    const unknown = translateAuthError({message: 'SQL syntax near SELECT * FROM secrets'});
    assert.equal(unknown.includes('SELECT'), false);
    assert.equal(unknown.includes('secrets'), false);
  });
});
