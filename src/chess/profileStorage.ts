import {StorageLike} from './localGameStorage';
import {
  createDefaultProfile,
  isAllowedAvatarUrl,
  validateProfileUpdate,
} from './profileLogic';
import {PlayerProfile} from './profileTypes';

export const PROFILE_STORAGE_KEY = 'chessium.profile.v1';
export const PROFILE_STORAGE_VERSION = 1;
export const PROFILE_UPDATED_EVENT = 'chessium:profile-updated';

interface PersistedProfileV1 {
  version: number;
  savedAt: string;
  profile: PlayerProfile;
}

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function isValidNullableIsoDate(value: unknown): value is string | null {
  if (value === null) return true;
  if (typeof value !== 'string' || value.trim().length === 0) return false;
  return Number.isFinite(Date.parse(value));
}

export function savePlayerProfile(
  profile: PlayerProfile,
  nowMs: number = Date.now(),
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  if (!storage) return false;

  const validation = validateProfileUpdate({
    displayName: profile.displayName,
    username: profile.username,
    bio: profile.bio,
    avatarUrl: profile.avatarUrl,
  });
  if (!validation.ok) {
    return false;
  }

  if (
    !isValidNullableIsoDate(profile.registeredAt) ||
    !isValidNullableIsoDate(profile.updatedAt)
  ) {
    return false;
  }

  try {
    const payload: PersistedProfileV1 = {
      version: PROFILE_STORAGE_VERSION,
      savedAt: new Date(nowMs).toISOString(),
      profile: {
        ...validation.normalized,
        registeredAt: profile.registeredAt,
        updatedAt: profile.updatedAt,
      },
    };
    storage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function clearPlayerProfile(
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    storage.removeItem(PROFILE_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function loadPlayerProfile(
  storage: StorageLike | null = getDefaultStorage()
): PlayerProfile {
  if (!storage) return createDefaultProfile();

  let raw: string | null = null;
  try {
    raw = storage.getItem(PROFILE_STORAGE_KEY);
  } catch {
    return createDefaultProfile();
  }

  if (!raw) return createDefaultProfile();

  try {
    const parsed = JSON.parse(raw) as Partial<PersistedProfileV1>;
    if (
      !parsed ||
      parsed.version !== PROFILE_STORAGE_VERSION ||
      !parsed.profile ||
      typeof parsed.profile !== 'object'
    ) {
      clearPlayerProfile(storage);
      return createDefaultProfile();
    }

    const p = parsed.profile as Partial<PlayerProfile>;
    if (
      typeof p.displayName !== 'string' ||
      typeof p.username !== 'string' ||
      typeof p.bio !== 'string' ||
      typeof p.avatarUrl !== 'string' ||
      !isAllowedAvatarUrl(p.avatarUrl) ||
      !isValidNullableIsoDate(p.registeredAt) ||
      !isValidNullableIsoDate(p.updatedAt)
    ) {
      clearPlayerProfile(storage);
      return createDefaultProfile();
    }

    const validation = validateProfileUpdate({
      displayName: p.displayName,
      username: p.username,
      bio: p.bio,
      avatarUrl: p.avatarUrl,
    });
    if (!validation.ok) {
      clearPlayerProfile(storage);
      return createDefaultProfile();
    }

    return {
      ...validation.normalized,
      registeredAt: p.registeredAt,
      updatedAt: p.updatedAt,
    };
  } catch {
    clearPlayerProfile(storage);
    return createDefaultProfile();
  }
}
