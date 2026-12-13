import {
  DEFAULT_AVATAR_URL,
  PROFILE_AVATAR_OPTIONS,
  PROFILE_CONSTRAINTS,
  type PlayerProfile,
  type ProfileUpdateInput,
  type ProfileValidationErrors,
} from '../../chess';
import type {ProfileRow} from './database.types';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const USERNAME_PATTERN = /^[a-zA-Z0-9_-]{3,20}$/;
const ALLOWED_PRESET_AVATARS = new Set<string>(
  PROFILE_AVATAR_OPTIONS.map((item) => item.src)
);

export const AUTH_CONSTRAINTS = {
  emailMax: 254,
  passwordMin: 8,
  passwordMax: 128,
} as const;

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@+/, '');
}

export function normalizeDisplayName(raw: string): string {
  return raw.replace(/[\u0000-\u001F\u007F]/g, '').trim();
}

export function validateEmail(raw: string): string | null {
  const email = normalizeEmail(raw);
  if (!email) return 'Введите email';
  if (email.length > AUTH_CONSTRAINTS.emailMax || !EMAIL_PATTERN.test(email)) {
    return 'Введите корректный email адрес';
  }
  return null;
}

export function validateUsername(raw: string): string | null {
  const username = normalizeUsername(raw);
  if (!username) return 'Введите username';
  if (username.length < PROFILE_CONSTRAINTS.usernameMin) {
    return `Минимум ${PROFILE_CONSTRAINTS.usernameMin} символа`;
  }
  if (username.length > PROFILE_CONSTRAINTS.usernameMax) {
    return `Максимум ${PROFILE_CONSTRAINTS.usernameMax} символов`;
  }
  if (!USERNAME_PATTERN.test(username)) {
    return 'Допустимы только латинские буквы, цифры, _ и -';
  }
  return null;
}

export function validateDisplayName(raw: string): string | null {
  const displayName = normalizeDisplayName(raw);
  if (!displayName) return 'Введите отображаемое имя';
  if (displayName.length < PROFILE_CONSTRAINTS.displayNameMin) {
    return `Минимум ${PROFILE_CONSTRAINTS.displayNameMin} символа`;
  }
  if (displayName.length > PROFILE_CONSTRAINTS.displayNameMax) {
    return `Максимум ${PROFILE_CONSTRAINTS.displayNameMax} символов`;
  }
  return null;
}

export function validatePassword(
  password: string,
  options: {requireComplexity?: boolean} = {requireComplexity: true}
): string | null {
  if (!password) return 'Введите пароль';
  if (password.length < AUTH_CONSTRAINTS.passwordMin) {
    return `Пароль должен содержать минимум ${AUTH_CONSTRAINTS.passwordMin} символов`;
  }
  if (password.length > AUTH_CONSTRAINTS.passwordMax) {
    return `Пароль не должен превышать ${AUTH_CONSTRAINTS.passwordMax} символов`;
  }
  if (options.requireComplexity !== false) {
    const hasLetter = /\p{L}/u.test(password);
    const hasDigit = /\d/.test(password);
    if (!hasLetter || !hasDigit) {
      return 'Пароль должен содержать хотя бы одну букву и одну цифру';
    }
  }
  return null;
}

export function validatePasswordConfirmation(
  password: string,
  confirmation: string
): string | null {
  if (!confirmation) return 'Повторите пароль';
  if (password !== confirmation) return 'Пароли не совпадают';
  return null;
}

export function isValidCloudAvatarUrl(raw: string | null | undefined): boolean {
  if (!raw) return true;
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (ALLOWED_PRESET_AVATARS.has(trimmed)) return true;

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function sanitizeAvatarUrlForDisplay(raw: string | null | undefined): string {
  if (!raw) return DEFAULT_AVATAR_URL;
  const trimmed = raw.trim();
  if (ALLOWED_PRESET_AVATARS.has(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // fall through
  }
  return DEFAULT_AVATAR_URL;
}

export function validateCloudProfileUpdate(input: ProfileUpdateInput):
  | {ok: true; normalized: ProfileUpdateInput}
  | {ok: false; errors: ProfileValidationErrors} {
  const errors: ProfileValidationErrors = {};
  const displayName = normalizeDisplayName(input.displayName);
  const username = normalizeUsername(input.username);
  const bio = input.bio.trim();
  const avatarUrl = input.avatarUrl.trim();

  const displayNameError = validateDisplayName(displayName);
  if (displayNameError) errors.displayName = displayNameError;

  const usernameError = validateUsername(username);
  if (usernameError) errors.username = usernameError;

  if (bio.length > PROFILE_CONSTRAINTS.bioMax) {
    errors.bio = `Максимум ${PROFILE_CONSTRAINTS.bioMax} символов`;
  }

  if (!avatarUrl || !isValidCloudAvatarUrl(avatarUrl)) {
    errors.avatarUrl = 'Некорректный адрес аватара';
  }

  if (Object.keys(errors).length > 0) {
    return {ok: false, errors};
  }

  return {
    ok: true,
    normalized: {
      displayName,
      username,
      bio,
      avatarUrl,
    },
  };
}

export interface SignUpFormInput {
  email: string;
  username: string;
  displayName: string;
  password: string;
  passwordConfirmation: string;
}

export interface SignUpValidationErrors {
  email?: string;
  username?: string;
  displayName?: string;
  password?: string;
  passwordConfirmation?: string;
}

export function validateSignUpInput(input: SignUpFormInput):
  | {
      ok: true;
      normalized: {
        email: string;
        username: string;
        displayName: string;
        password: string;
      };
    }
  | {ok: false; errors: SignUpValidationErrors} {
  const errors: SignUpValidationErrors = {};
  const emailError = validateEmail(input.email);
  const usernameError = validateUsername(input.username);
  const displayNameError = validateDisplayName(input.displayName);
  const passwordError = validatePassword(input.password, {
    requireComplexity: true,
  });
  const confirmError = validatePasswordConfirmation(
    input.password,
    input.passwordConfirmation
  );

  if (emailError) errors.email = emailError;
  if (usernameError) errors.username = usernameError;
  if (displayNameError) errors.displayName = displayNameError;
  if (passwordError) errors.password = passwordError;
  if (confirmError) errors.passwordConfirmation = confirmError;

  if (Object.keys(errors).length > 0) {
    return {ok: false, errors};
  }

  return {
    ok: true,
    normalized: {
      email: normalizeEmail(input.email),
      username: normalizeUsername(input.username),
      displayName: normalizeDisplayName(input.displayName),
      password: input.password,
    },
  };
}

export function mapProfileRowToPlayerProfile(row: ProfileRow): PlayerProfile {
  return {
    displayName: row.display_name,
    username: row.username,
    bio: row.bio ?? '',
    avatarUrl: sanitizeAvatarUrlForDisplay(row.avatar_url),
    registeredAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
