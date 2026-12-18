export interface DevTeamUpdatePost {
  id: string;
  body: string;
  createdAt: string;
}

export type FriendRelation = 'friend' | 'incoming_request';

export interface FriendContact {
  id: string;
  name: string;
  avatarUrl?: string;
  isOnline: boolean;
  isInGame?: boolean;
  lastSeenLabel: string;
  rating?: number;
  isCrown?: boolean;
  relation: FriendRelation;
}

const LEGACY_MESSAGES_KEY = 'chessium.messages.v1';
const LEGACY_FRIENDS_KEY = 'chessium.friends.v1';
const DEVTEAM_UPDATES_STORAGE_KEY = 'chessium.devteam_updates.v2';
const FRIENDS_STORAGE_KEY = 'chessium.friends.v2';

export const DEFAULT_DEVTEAM_POSTS: DevTeamUpdatePost[] = [];
export const DEFAULT_FRIENDS_LIST: FriendContact[] = [];

function clearLegacyMockSocialKeys(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(LEGACY_MESSAGES_KEY);
    window.localStorage.removeItem(LEGACY_FRIENDS_KEY);
  } catch {
    // ignore storage errors
  }
}

export function loadDevTeamUpdates(): DevTeamUpdatePost[] {
  clearLegacyMockSocialKeys();
  if (typeof window === 'undefined') return DEFAULT_DEVTEAM_POSTS;
  try {
    const raw = window.localStorage.getItem(DEVTEAM_UPDATES_STORAGE_KEY);
    if (!raw) return DEFAULT_DEVTEAM_POSTS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_DEVTEAM_POSTS;
    return parsed.filter(
      (item): item is DevTeamUpdatePost =>
        typeof item === 'object' &&
        item !== null &&
        typeof item.id === 'string' &&
        typeof item.body === 'string' &&
        typeof item.createdAt === 'string'
    );
  } catch {
    return DEFAULT_DEVTEAM_POSTS;
  }
}

export function saveDevTeamUpdates(posts: DevTeamUpdatePost[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DEVTEAM_UPDATES_STORAGE_KEY, JSON.stringify(posts));
  } catch {
    // ignore storage errors
  }
}

export function loadFriendsList(): FriendContact[] {
  clearLegacyMockSocialKeys();
  if (typeof window === 'undefined') return DEFAULT_FRIENDS_LIST;
  try {
    const raw = window.localStorage.getItem(FRIENDS_STORAGE_KEY);
    if (!raw) return DEFAULT_FRIENDS_LIST;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_FRIENDS_LIST;
    return parsed.filter(
      (item): item is FriendContact =>
        typeof item === 'object' &&
        item !== null &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        (item.relation === 'friend' || item.relation === 'incoming_request')
    );
  } catch {
    return DEFAULT_FRIENDS_LIST;
  }
}

export function saveFriendsList(friends: FriendContact[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FRIENDS_STORAGE_KEY, JSON.stringify(friends));
  } catch {
    // ignore storage errors
  }
}
