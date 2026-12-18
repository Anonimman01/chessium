import {useEffect, useMemo, useRef, useState} from 'react';
import {useLocation} from 'react-router-dom';
import {useAuth} from '../contexts/AuthContext';
import {supabase} from '../lib/supabase/client';
import {
  ONLINE_PRESENCE_CHANNEL,
  touchCloudUserPresence,
} from '../lib/supabase/profileService';
import type {OnlinePlayer} from '../utils/dashboardLogic';
import type {LiveWsUserPresence} from '../utils/presenceHelpers';
import {usePlayerProfile} from './usePlayerProfile';

const HEARTBEAT_INTERVAL_MS = 60_000;
const MIN_HEARTBEAT_GAP_MS = 45_000;

type PresenceSnapshotListener = (users: LiveWsUserPresence[]) => void;

const snapshotListeners = new Set<PresenceSnapshotListener>();
let latestRealtimeSnapshot: LiveWsUserPresence[] = [];

function parsePresenceState(
  rawState: Record<string, Array<Record<string, unknown>>>
): LiveWsUserPresence[] {
  const next: LiveWsUserPresence[] = [];
  for (const [key, entries] of Object.entries(rawState)) {
    if (!Array.isArray(entries) || entries.length === 0) continue;
    const first = entries[0] ?? {};
    const userId =
      typeof first.userId === 'string' && first.userId ? first.userId : key;
    if (!userId) continue;
    const path = typeof first.path === 'string' ? first.path : '';
    const username =
      typeof first.displayName === 'string' && first.displayName.trim()
        ? first.displayName.trim()
        : typeof first.username === 'string' && first.username.trim()
          ? first.username.trim()
          : 'Игрок';
    next.push({
      userId,
      username,
      avatarUrl: typeof first.avatarUrl === 'string' ? first.avatarUrl : undefined,
      activity: path.startsWith('/play') ? 'in_game' : 'online',
      roomId: 'realtime-site',
      connectionsCount: entries.length,
    });
  }
  return next;
}

function publishRealtimeSnapshot(next: LiveWsUserPresence[]): void {
  latestRealtimeSnapshot = next;
  for (const listener of snapshotListeners) {
    listener(next);
  }
}

export function subscribeRealtimeOnlinePresence(
  listener: PresenceSnapshotListener
): () => void {
  snapshotListeners.add(listener);
  listener(latestRealtimeSnapshot);
  return () => {
    snapshotListeners.delete(listener);
  };
}

/**
 * Periodically updates `profiles.last_seen_at` AND tracks real-time Supabase Presence
 * across all pages and devices for authenticated users.
 */
export function usePresenceHeartbeat(): void {
  const {authStatus, user, isConfigured} = useAuth();
  const profile = usePlayerProfile();
  const {pathname} = useLocation();
  const lastTouchMsRef = useRef<number>(0);
  const lastUserIdRef = useRef<string | null>(null);
  const inFlightRef = useRef<boolean>(false);
  const channelRef = useRef<ReturnType<NonNullable<typeof supabase>['channel']> | null>(
    null
  );
  const subscribedRef = useRef(false);
  const latestPayloadRef = useRef<{
    userId: string;
    username: string;
    displayName: string;
    avatarUrl?: string;
    path: string;
    onlineAt: string;
  } | null>(null);

  const username =
    profile?.username || user?.email?.split('@')[0] || 'player';
  const displayName =
    profile?.displayName || profile?.username || user?.email?.split('@')[0] || 'Игрок';
  const avatarUrl = profile?.avatarUrl;

  if (authStatus === 'authenticated' && user) {
    latestPayloadRef.current = {
      userId: user.id,
      username,
      displayName,
      avatarUrl,
      path: pathname,
      onlineAt: new Date().toISOString(),
    };
  } else {
    latestPayloadRef.current = null;
  }

  // 1. Database last_seen_at heartbeat
  useEffect(() => {
    const client = supabase;
    if (authStatus !== 'authenticated' || !user || !isConfigured || !client) {
      lastUserIdRef.current = null;
      lastTouchMsRef.current = 0;
      return;
    }

    const isNewUser = lastUserIdRef.current !== user.id;
    lastUserIdRef.current = user.id;

    let cancelled = false;

    const ping = async (force = false) => {
      if (cancelled || inFlightRef.current) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

      const now = Date.now();
      if (!force && now - lastTouchMsRef.current < MIN_HEARTBEAT_GAP_MS) {
        return;
      }

      inFlightRef.current = true;
      lastTouchMsRef.current = now;
      try {
        await touchCloudUserPresence(client, user.id);
      } finally {
        inFlightRef.current = false;
      }
    };

    if (isNewUser) {
      lastTouchMsRef.current = 0;
    }
    void ping(isNewUser);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void ping(false);
      }
    }, HEARTBEAT_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void ping(false);
      }
    };

    const handleFocusOrOnline = () => {
      if (document.visibilityState === 'visible') {
        void ping(false);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocusOrOnline);
    window.addEventListener('online', handleFocusOrOnline);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocusOrOnline);
      window.removeEventListener('online', handleFocusOrOnline);
    };
  }, [authStatus, isConfigured, user]);

  // 2. Real-time Supabase Presence channel across all devices/pages
  useEffect(() => {
    const client = supabase;
    if (authStatus !== 'authenticated' || !user || !isConfigured || !client) {
      publishRealtimeSnapshot([]);
      return;
    }

    let disposed = false;
    subscribedRef.current = false;

    const channel = client.channel(ONLINE_PRESENCE_CHANNEL, {
      config: {
        presence: {
          key: user.id,
        },
      },
    });
    channelRef.current = channel;

    const syncState = () => {
      if (disposed) return;
      const state = channel.presenceState<Record<string, unknown>>();
      publishRealtimeSnapshot(parsePresenceState(state));
    };

    channel
      .on('presence', {event: 'sync'}, syncState)
      .on('presence', {event: 'join'}, syncState)
      .on('presence', {event: 'leave'}, syncState)
      .subscribe((status) => {
        if (disposed) return;
        if (status === 'SUBSCRIBED') {
          subscribedRef.current = true;
          if (latestPayloadRef.current) {
            void channel.track(latestPayloadRef.current);
          }
          syncState();
        }
      });

    return () => {
      disposed = true;
      subscribedRef.current = false;
      channelRef.current = null;
      void channel.untrack();
      void client.removeChannel(channel);
      publishRealtimeSnapshot([]);
    };
  }, [authStatus, isConfigured, user]);

  // Update tracked route/profile metadata when path or profile changes
  useEffect(() => {
    const channel = channelRef.current;
    if (!channel || !subscribedRef.current || !latestPayloadRef.current) return;
    void channel.track(latestPayloadRef.current);
  }, [pathname, username, displayName, avatarUrl]);
}

export function useOnlinePlayers(excludeUserId?: string | null): OnlinePlayer[] {
  const [rawPresence, setRawPresence] = useState<LiveWsUserPresence[]>(() => latestRealtimeSnapshot);

  useEffect(() => {
    return subscribeRealtimeOnlinePresence(setRawPresence);
  }, []);

  return useMemo(() => {
    return rawPresence
      .filter((entry) => !excludeUserId || entry.userId !== excludeUserId)
      .map<OnlinePlayer>((entry) => ({
        id: entry.userId,
        name: entry.username,
        avatarUrl: entry.avatarUrl || '/assets/chessium/avatar-player.png',
        isOnline: true,
        activity: entry.activity === 'in_game' ? 'in_game' : 'online',
      }));
  }, [rawPresence, excludeUserId]);
}
