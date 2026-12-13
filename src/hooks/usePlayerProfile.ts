import {useEffect, useMemo, useState} from 'react';
import {
  PROFILE_STORAGE_KEY,
  PROFILE_UPDATED_EVENT,
  PlayerProfile,
  loadPlayerProfile,
} from '../chess';
import {useAuth} from '../contexts/AuthContext';
import {mapProfileRowToPlayerProfile} from '../lib/supabase/authValidation';

function areProfilesEqual(a: PlayerProfile, b: PlayerProfile): boolean {
  return (
    a.displayName === b.displayName &&
    a.username === b.username &&
    a.bio === b.bio &&
    a.avatarUrl === b.avatarUrl &&
    a.registeredAt === b.registeredAt &&
    a.updatedAt === b.updatedAt
  );
}

export function usePlayerProfile(): PlayerProfile {
  const {authStatus, profile: cloudProfile} = useAuth();
  const [localProfile, setLocalProfile] = useState<PlayerProfile>(() =>
    loadPlayerProfile()
  );

  useEffect(() => {
    const sync = () => {
      const latest = loadPlayerProfile();
      setLocalProfile((prev) => (areProfilesEqual(prev, latest) ? prev : latest));
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === PROFILE_STORAGE_KEY) {
        sync();
      }
    };

    window.addEventListener(PROFILE_UPDATED_EVENT, sync);
    window.addEventListener('storage', handleStorage);

    return () => {
      window.removeEventListener(PROFILE_UPDATED_EVENT, sync);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  return useMemo(() => {
    if (authStatus === 'authenticated' && cloudProfile) {
      return mapProfileRowToPlayerProfile(cloudProfile);
    }
    return localProfile;
  }, [authStatus, cloudProfile, localProfile]);
}
