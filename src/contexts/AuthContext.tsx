import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {Session, User} from '@supabase/supabase-js';
import {
  isSupabaseConfigured,
  supabase,
  supabaseConfigError,
} from '../lib/supabase/client';
import type {ProfileRow} from '../lib/supabase/database.types';
import {translateAuthError} from '../lib/supabase/authErrors';
import {executeWithJwtRetry} from '../lib/supabase/sessionGuard';
import {
  normalizeEmail,
  validateEmail,
  validatePassword,
  validateSignUpInput,
  type SignUpValidationErrors,
} from '../lib/supabase/authValidation';
import {updateCloudProfile} from '../lib/supabase/profileService';

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated' | 'error';

export interface SignUpParams {
  email: string;
  username: string;
  displayName: string;
  password: string;
  passwordConfirmation: string;
}

export interface SignUpResult {
  ok: boolean;
  requiresEmailConfirmation?: boolean;
  error?: string;
  fieldErrors?: SignUpValidationErrors;
}

export interface SignInParams {
  email: string;
  password: string;
}

export interface AuthActionResult {
  ok: boolean;
  error?: string;
}

export interface UpdateCloudProfileParams {
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
}

export interface UpdateCloudProfileResult {
  ok: boolean;
  profile?: ProfileRow;
  error?: string;
  fieldErrors?: {
    username?: string;
    displayName?: string;
    bio?: string;
    avatarUrl?: string;
  };
}

export interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: ProfileRow | null;
  authStatus: AuthStatus;
  authError: string | null;
  isConfigured: boolean;
  isPasswordRecovery: boolean;
  signUp: (input: SignUpParams) => Promise<SignUpResult>;
  signIn: (input: SignInParams) => Promise<AuthActionResult>;
  signInWithGoogle: (redirectPath?: string) => Promise<AuthActionResult>;
  signOut: () => Promise<AuthActionResult>;
  resetPassword: (email: string) => Promise<AuthActionResult>;
  updatePassword: (newPassword: string) => Promise<AuthActionResult>;
  refreshProfile: () => Promise<ProfileRow | null>;
  updateProfile: (input: UpdateCloudProfileParams) => Promise<UpdateCloudProfileResult>;
  applyProfileRow: (row: ProfileRow) => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{children: React.ReactNode}> = ({
  children,
}) => {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatus>(() =>
    isSupabaseConfigured ? 'loading' : 'unauthenticated'
  );
  const [authError, setAuthError] = useState<string | null>(null);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);

  const mountedRef = useRef(true);
  const authSeqRef = useRef(0);
  const inFlightProfileRef = useRef<{
    userId: string;
    promise: Promise<ProfileRow | null>;
  } | null>(null);
  const profileCacheRef = useRef<{userId: string; row: ProfileRow} | null>(null);

  const fetchProfileForUser = useCallback(
    async (userId: string, options: {force?: boolean} = {}): Promise<ProfileRow | null> => {
      const client = supabase;
      if (!client) return null;

      if (
        !options.force &&
        profileCacheRef.current &&
        profileCacheRef.current.userId === userId
      ) {
        return profileCacheRef.current.row;
      }

      if (
        inFlightProfileRef.current &&
        inFlightProfileRef.current.userId === userId
      ) {
        return inFlightProfileRef.current.promise;
      }

      const promise = (async () => {
        const {data, error} = await executeWithJwtRetry(client, async () =>
          await client
            .from('profiles')
            .select('*')
            .eq('id', userId)
            .maybeSingle()
        );

        if (error) {
          throw error;
        }

        if (data) {
          profileCacheRef.current = {userId, row: data};
        }
        return data ?? null;
      })();

      inFlightProfileRef.current = {userId, promise};
      try {
        return await promise;
      } finally {
        if (inFlightProfileRef.current?.promise === promise) {
          inFlightProfileRef.current = null;
        }
      }
    },
    []
  );

  const applySessionTransition = useCallback(
    async (nextSession: Session | null, options: {forceProfileFetch?: boolean} = {}) => {
      const seq = ++authSeqRef.current;

      if (!nextSession?.user) {
        profileCacheRef.current = null;
        if (!mountedRef.current || seq !== authSeqRef.current) return;
        setSession(null);
        setProfile(null);
        setAuthError(null);
        setAuthStatus('unauthenticated');
        return;
      }

      setSession(nextSession);
      setAuthError(null);

      try {
        const row = await fetchProfileForUser(nextSession.user.id, {
          force: options.forceProfileFetch,
        });
        if (!mountedRef.current || seq !== authSeqRef.current) return;

        setProfile(row);
        if (!row) {
          setAuthError(
            'Профиль игрока для этого аккаунта не найден. Попробуйте обновить страницу или обратитесь в поддержку.'
          );
          setAuthStatus('error');
          return;
        }
        setAuthStatus('authenticated');
      } catch (err) {
        if (!mountedRef.current || seq !== authSeqRef.current) return;
        setProfile(null);
        setAuthError(translateAuthError(err));
        setAuthStatus('error');
      }
    },
    [fetchProfileForUser]
  );

  useEffect(() => {
    mountedRef.current = true;

    const client = supabase;
    if (!isSupabaseConfigured || !client) {
      setSession(null);
      setProfile(null);
      setAuthError(null);
      setAuthStatus('unauthenticated');
      return () => {
        mountedRef.current = false;
      };
    }

    let initialHandled = false;

    const initializeAuth = async () => {
      try {
        const {data, error} = await client.auth.getSession();
        if (!mountedRef.current) return;
        if (error) {
          await applySessionTransition(null);
          setAuthError(translateAuthError(error));
          return;
        }

        let activeSession = data.session ?? null;
        if (
          activeSession?.expires_at &&
          activeSession.expires_at * 1000 <= Date.now() + 60_000
        ) {
          const {data: refreshed, error: refreshErr} =
            await client.auth.refreshSession();
          if (!mountedRef.current) return;
          activeSession = !refreshErr ? (refreshed.session ?? null) : null;
        }

        initialHandled = true;
        await applySessionTransition(activeSession);
      } catch (err) {
        if (!mountedRef.current) return;
        setSession(null);
        setProfile(null);
        setAuthError(translateAuthError(err));
        setAuthStatus('error');
      }
    };

    void initializeAuth();

    const refreshOnResume = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      void client.auth.getSession().then(({data}) => {
        const current = data.session;
        if (
          current?.expires_at &&
          current.expires_at * 1000 <= Date.now() + 60_000
        ) {
          void client.auth.refreshSession();
        }
      });
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('focus', refreshOnResume);
      document.addEventListener('visibilitychange', refreshOnResume);
    }

    const {data: subscriptionData} = client.auth.onAuthStateChange(
      (event, nextSession) => {
        if (!mountedRef.current) return;

        if (event === 'PASSWORD_RECOVERY') {
          setIsPasswordRecovery(true);
        } else if (event === 'SIGNED_OUT') {
          setIsPasswordRecovery(false);
        }

        if (event === 'INITIAL_SESSION' && initialHandled) {
          return;
        }
        if (event === 'INITIAL_SESSION') {
          initialHandled = true;
        }

        void applySessionTransition(nextSession, {
          forceProfileFetch: event === 'USER_UPDATED',
        });
      }
    );

    return () => {
      mountedRef.current = false;
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', refreshOnResume);
        document.removeEventListener('visibilitychange', refreshOnResume);
      }
      subscriptionData.subscription.unsubscribe();
    };
  }, [applySessionTransition]);

  const refreshProfile = useCallback(async (): Promise<ProfileRow | null> => {
    if (!supabase || !session?.user) return null;
    try {
      const row = await fetchProfileForUser(session.user.id, {force: true});
      if (mountedRef.current) {
        setProfile(row);
        if (row) {
          setAuthError(null);
          setAuthStatus('authenticated');
        }
      }
      return row;
    } catch (err) {
      if (mountedRef.current) {
        setAuthError(translateAuthError(err));
      }
      return null;
    }
  }, [fetchProfileForUser, session?.user]);

  const signUp = useCallback(
    async (input: SignUpParams): Promise<SignUpResult> => {
      const validation = validateSignUpInput(input);
      if (!validation.ok) {
        return {
          ok: false,
          fieldErrors: validation.errors,
          error: 'Проверьте правильность заполнения формы.',
        };
      }

      if (!supabase) {
        return {
          ok: false,
          error: translateAuthError({message: supabaseConfigError ?? 'не настроен'}),
        };
      }

      const {email, username, displayName, password} = validation.normalized;

      try {
        const {data: available, error: rpcError} = await supabase.rpc(
          'is_username_available',
          {candidate_username: username}
        );

        if (!rpcError && available === false) {
          return {
            ok: false,
            error: 'Этот username уже занят. Выберите другой.',
            fieldErrors: {username: 'Этот username уже занят.'},
          };
        }
      } catch {
        // Proceed to signUp where DB trigger enforces atomic uniqueness as fallback
      }

      try {
        const redirectBase =
          typeof window !== 'undefined' ? `${window.location.origin}/login` : undefined;

        const {data, error} = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: redirectBase,
            data: {
              username,
              display_name: displayName,
              avatar_url: '/assets/chessium/avatar-player.png',
            },
          },
        });

        if (error) {
          const translated = translateAuthError(error);
          const isUsernameConflict =
            translated.includes('username') ||
            error.message.toLowerCase().includes('username_taken');
          return {
            ok: false,
            error: translated,
            fieldErrors: isUsernameConflict ? {username: translated} : undefined,
          };
        }

        if (
          data.user &&
          Array.isArray(data.user.identities) &&
          data.user.identities.length === 0
        ) {
          return {
            ok: false,
            error: 'Аккаунт с таким email уже зарегистрирован.',
            fieldErrors: {email: 'Этот email уже используется.'},
          };
        }

        if (data.session) {
          await applySessionTransition(data.session, {forceProfileFetch: true});
          return {ok: true, requiresEmailConfirmation: false};
        }

        return {ok: true, requiresEmailConfirmation: true};
      } catch (err) {
        return {ok: false, error: translateAuthError(err)};
      }
    },
    [applySessionTransition]
  );

  const signIn = useCallback(
    async (input: SignInParams): Promise<AuthActionResult> => {
      const emailErr = validateEmail(input.email);
      if (emailErr) {
        return {ok: false, error: emailErr};
      }
      if (!input.password) {
        return {ok: false, error: 'Введите пароль.'};
      }

      if (!supabase) {
        return {
          ok: false,
          error: translateAuthError({message: supabaseConfigError ?? 'не настроен'}),
        };
      }

      try {
        const {data, error} = await supabase.auth.signInWithPassword({
          email: normalizeEmail(input.email),
          password: input.password,
        });

        if (error) {
          return {ok: false, error: translateAuthError(error)};
        }

        await applySessionTransition(data.session ?? null, {
          forceProfileFetch: true,
        });
        return {ok: true};
      } catch (err) {
        return {ok: false, error: translateAuthError(err)};
      }
    },
    [applySessionTransition]
  );

  const signInWithGoogle = useCallback(
    async (redirectPath = '/profile'): Promise<AuthActionResult> => {
      if (!supabase) {
        return {
          ok: false,
          error: translateAuthError({message: supabaseConfigError ?? 'не настроен'}),
        };
      }

      try {
        const safePath =
          redirectPath.startsWith('/') && !redirectPath.startsWith('//')
            ? redirectPath
            : '/profile';
        const redirectTo =
          typeof window !== 'undefined'
            ? `${window.location.origin}${safePath}`
            : undefined;

        const {error} = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: {
            redirectTo,
          },
        });

        if (error) {
          return {ok: false, error: translateAuthError(error)};
        }

        return {ok: true};
      } catch (err) {
        return {ok: false, error: translateAuthError(err)};
      }
    },
    []
  );

  const signOut = useCallback(async (): Promise<AuthActionResult> => {
    if (!supabase) {
      return {ok: true};
    }

    try {
      const {error} = await supabase.auth.signOut();
      if (error) {
        return {ok: false, error: translateAuthError(error)};
      }
      profileCacheRef.current = null;
      setIsPasswordRecovery(false);
      await applySessionTransition(null);
      return {ok: true};
    } catch (err) {
      return {ok: false, error: translateAuthError(err)};
    }
  }, [applySessionTransition]);

  const resetPassword = useCallback(
    async (email: string): Promise<AuthActionResult> => {
      const emailErr = validateEmail(email);
      if (emailErr) {
        return {ok: false, error: emailErr};
      }

      if (!supabase) {
        return {
          ok: false,
          error: translateAuthError({message: supabaseConfigError ?? 'не настроен'}),
        };
      }

      try {
        const redirectTo =
          typeof window !== 'undefined'
            ? `${window.location.origin}/reset-password`
            : undefined;

        const {error} = await supabase.auth.resetPasswordForEmail(
          normalizeEmail(email),
          redirectTo ? {redirectTo} : undefined
        );

        if (error) {
          return {ok: false, error: translateAuthError(error)};
        }
        return {ok: true};
      } catch (err) {
        return {ok: false, error: translateAuthError(err)};
      }
    },
    []
  );

  const updatePassword = useCallback(
    async (newPassword: string): Promise<AuthActionResult> => {
      const passwordErr = validatePassword(newPassword, {
        requireComplexity: true,
      });
      if (passwordErr) {
        return {ok: false, error: passwordErr};
      }

      if (!supabase) {
        return {
          ok: false,
          error: translateAuthError({message: supabaseConfigError ?? 'не настроен'}),
        };
      }

      try {
        const {data, error} = await supabase.auth.updateUser({
          password: newPassword,
        });

        if (error) {
          return {ok: false, error: translateAuthError(error)};
        }

        if (mountedRef.current) {
          setIsPasswordRecovery(false);
          if (data.user && session) {
            setSession({...session, user: data.user});
          }
        }
        return {ok: true};
      } catch (err) {
        return {ok: false, error: translateAuthError(err)};
      }
    },
    [session]
  );

  const applyProfileRow = useCallback((row: ProfileRow) => {
    profileCacheRef.current = {userId: row.id, row};
    if (mountedRef.current) {
      setProfile(row);
    }
  }, []);

  const updateProfile = useCallback(
    async (input: UpdateCloudProfileParams): Promise<UpdateCloudProfileResult> => {
      if (!supabase || !session?.user) {
        return {
          ok: false,
          error: 'Требуется активная сессия аккаунта для сохранения профиля.',
        };
      }

      const result = await updateCloudProfile(supabase, session.user.id, {
        displayName: input.displayName,
        username: input.username,
        bio: input.bio,
        avatarUrl: input.avatarUrl,
      });

      if (result.ok && result.profile) {
        applyProfileRow(result.profile);
      }

      return result;
    },
    [session?.user, applyProfileRow]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      authStatus,
      authError,
      isConfigured: isSupabaseConfigured,
      isPasswordRecovery,
      signUp,
      signIn,
      signInWithGoogle,
      signOut,
      resetPassword,
      updatePassword,
      refreshProfile,
      updateProfile,
      applyProfileRow,
    }),
    [
      session,
      profile,
      authStatus,
      authError,
      isPasswordRecovery,
      signUp,
      signIn,
      signInWithGoogle,
      signOut,
      resetPassword,
      updatePassword,
      refreshProfile,
      updateProfile,
      applyProfileRow,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
