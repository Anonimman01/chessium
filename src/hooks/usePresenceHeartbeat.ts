import {useEffect, useRef} from 'react';
import {useAuth} from '../contexts/AuthContext';
import {supabase} from '../lib/supabase/client';
import {touchCloudUserPresence} from '../lib/supabase/profileService';

const HEARTBEAT_INTERVAL_MS = 60_000;
const MIN_HEARTBEAT_GAP_MS = 45_000;

/**
 * Periodically updates `profiles.last_seen_at` for authenticated users across all pages,
 * throttled to avoid redundant DB writes while keeping admin online presence accurate.
 */
export function usePresenceHeartbeat(): void {
  const {authStatus, user, isConfigured} = useAuth();
  const lastTouchMsRef = useRef<number>(0);
  const lastUserIdRef = useRef<string | null>(null);
  const inFlightRef = useRef<boolean>(false);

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
}
