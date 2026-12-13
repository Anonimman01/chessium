import {useAuth} from '../contexts/AuthContext';

export interface AdminAccessState {
  isAdmin: boolean;
  isAuthenticated: boolean;
  isSupabaseConfigured: boolean;
  isLoading: boolean;
}

export function useAdminAccess(): AdminAccessState {
  const {authStatus, profile, isConfigured} = useAuth();
  const isAuthenticated = authStatus === 'authenticated';
  const isLoading = isConfigured && authStatus === 'loading';

  // Strictly grant CRM/tournament admin access only to authenticated Supabase admins.
  const isAdmin =
    isConfigured && isAuthenticated && profile?.role === 'admin';

  return {
    isAdmin,
    isAuthenticated,
    isSupabaseConfigured: isConfigured,
    isLoading,
  };
}
