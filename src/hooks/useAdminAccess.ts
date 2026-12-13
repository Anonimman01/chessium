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

  // In connected Supabase environments only profiles.role === 'admin' grants CRM/tournament admin access.
  // When Supabase is unconfigured (offline preview mode), local demo mode allows testing CRM workflows.
  const isAdmin = isConfigured
    ? isAuthenticated && profile?.role === 'admin'
    : true;

  return {
    isAdmin,
    isAuthenticated,
    isSupabaseConfigured: isConfigured,
    isLoading,
  };
}
