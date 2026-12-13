import {useMemo} from 'react';
import {PlayerProfile} from '../chess';
import {useAuth} from '../contexts/AuthContext';
import {mapProfileRowToPlayerProfile} from '../lib/supabase/authValidation';

export function usePlayerProfile(): PlayerProfile | null {
  const {authStatus, profile: cloudProfile} = useAuth();

  return useMemo(() => {
    if (authStatus === 'authenticated' && cloudProfile) {
      return mapProfileRowToPlayerProfile(cloudProfile);
    }
    return null;
  }, [authStatus, cloudProfile]);
}
