import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {AlertCircle} from 'lucide-react';
import {useNavigate, useSearchParams} from 'react-router-dom';
import {
  TOURNAMENTS_UPDATED_EVENT,
  Tournament,
  TournamentFilterFormat,
  TournamentFilterStatus,
  TournamentMatchResult,
  cancelTournament,
  filterTournaments,
  getTournamentsStorageKey,
  loadTournaments,
  recordMatchResult,
  registerParticipant,
  saveTournaments,
  startTournament,
  unregisterParticipant,
} from '../chess';
import {
  CreateTournamentDialog,
  TournamentCard,
  TournamentDetails,
  TournamentEmptyState,
  TournamentFilters,
  TournamentHeader,
} from '../components/tournaments';
import {useAuth} from '../contexts/AuthContext';
import {useAdminAccess, usePlayerProfile} from '../hooks';
import {
  createSharedTournament,
  fetchSharedTournaments,
  joinSharedTournament,
  leaveSharedTournament,
  updateSharedTournament,
} from '../lib/supabase/adminService';
import {supabase} from '../lib/supabase/client';

export const TournamentsPage: React.FC = () => {
  const navigate = useNavigate();
  const {authStatus, user} = useAuth();
  const {isAdmin, isSupabaseConfigured} = useAdminAccess();
  const isAuthenticated = authStatus === 'authenticated' && Boolean(user);
  const tournamentScopeKey = useMemo(() => {
    if (authStatus === 'loading' || authStatus === 'error') return null;
    if (isAuthenticated && user) return `user:${user.id}`;
    return 'guest';
  }, [authStatus, isAuthenticated, user]);
  const currentPlayerId = user?.id ?? 'guest';

  const [searchParams, setSearchParams] = useSearchParams();
  const [tournaments, setTournaments] = useState<Tournament[]>(() =>
    !isSupabaseConfigured && tournamentScopeKey
      ? loadTournaments(undefined, tournamentScopeKey)
      : []
  );
  const [loadingCloud, setLoadingCloud] = useState(isSupabaseConfigured);
  const profile = usePlayerProfile();
  const [statusFilter, setStatusFilter] = useState<TournamentFilterStatus>('all');
  const [formatFilter, setFormatFilter] = useState<TournamentFilterFormat>('all');
  const selectedId = searchParams.get('id');
  const [createOpen, setCreateOpen] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  useEffect(() => {
    setActionError(null);
    setActionNotice(null);
  }, [selectedId]);

  const refreshTournaments = useCallback(
    async (silent = false) => {
      if (isSupabaseConfigured && supabase) {
        if (!silent) {
          setLoadingCloud(true);
        }
        const res = await fetchSharedTournaments(supabase);
        if (!silent) {
          setLoadingCloud(false);
        }
        if (res.ok) {
          setTournaments(res.data);
          setGlobalError(null);
        } else if (!silent) {
          setGlobalError(res.error);
        }
        return;
      }

      setTournaments(
        tournamentScopeKey ? loadTournaments(undefined, tournamentScopeKey) : []
      );
    },
    [isSupabaseConfigured, tournamentScopeKey]
  );

  useEffect(() => {
    void refreshTournaments(false);
  }, [refreshTournaments]);

  useEffect(() => {
    if (isSupabaseConfigured) {
      const handleRefresh = () => {
        void refreshTournaments(true);
      };
      const pollTimer = window.setInterval(() => {
        if (document.visibilityState === 'visible') {
          void refreshTournaments(true);
        }
      }, 5000);
      window.addEventListener(TOURNAMENTS_UPDATED_EVENT, handleRefresh);
      window.addEventListener('focus', handleRefresh);
      return () => {
        window.clearInterval(pollTimer);
        window.removeEventListener(TOURNAMENTS_UPDATED_EVENT, handleRefresh);
        window.removeEventListener('focus', handleRefresh);
      };
    }

    if (!tournamentScopeKey) return;
    const expectedKey = getTournamentsStorageKey(tournamentScopeKey);
    const syncTournaments = () => {
      setTournaments(loadTournaments(undefined, tournamentScopeKey));
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === expectedKey) {
        syncTournaments();
      }
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener(TOURNAMENTS_UPDATED_EVENT, syncTournaments);
    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(TOURNAMENTS_UPDATED_EVENT, syncTournaments);
    };
  }, [isSupabaseConfigured, tournamentScopeKey, refreshTournaments]);

  const persistLocalTournaments = useCallback(
    (next: Tournament[]): boolean => {
      if (!tournamentScopeKey) return false;
      const ok = saveTournaments(next, Date.now(), undefined, tournamentScopeKey);
      if (!ok) {
        return false;
      }
      setTournaments(next);
      setGlobalError(null);
      window.dispatchEvent(new Event(TOURNAMENTS_UPDATED_EVENT));
      return true;
    },
    [tournamentScopeKey]
  );

  const statusCounts = useMemo<Record<TournamentFilterStatus, number>>(() => {
    const byFormat =
      formatFilter === 'all'
        ? tournaments
        : tournaments.filter((t) => t.format === formatFilter);

    return {
      all: byFormat.length,
      registration: byFormat.filter((t) => t.status === 'registration').length,
      upcoming: byFormat.filter((t) => t.status === 'upcoming').length,
      in_progress: byFormat.filter((t) => t.status === 'in_progress').length,
      completed: byFormat.filter((t) => t.status === 'completed').length,
      mine: byFormat.filter(
        (t) =>
          t.createdBy === currentPlayerId ||
          t.participants.some((p) => p.id === currentPlayerId)
      ).length,
    };
  }, [tournaments, formatFilter, currentPlayerId]);

  const filteredTournaments = useMemo(
    () =>
      filterTournaments(tournaments, statusFilter, formatFilter, currentPlayerId),
    [tournaments, statusFilter, formatFilter, currentPlayerId]
  );

  const selectedTournament = useMemo(
    () => (selectedId ? tournaments.find((t) => t.id === selectedId) ?? null : null),
    [selectedId, tournaments]
  );

  const handleOpenCreate = () => {
    if (!isAdmin) return;
    setGlobalError(null);
    setCreateOpen(true);
  };

  const handleCreateTournament = (created: Tournament): boolean => {
    if (!isAdmin) return false;

    if (isSupabaseConfigured && supabase && user) {
      const shared: Tournament = {...created, isLocal: false, createdBy: user.id};
      void createSharedTournament(supabase, shared, user.id).then((res) => {
        if (!res.ok) {
          setGlobalError(res.error);
          return;
        }
        setTournaments((prev) => [res.data, ...prev]);
        setGlobalError(null);
        window.dispatchEvent(new Event(TOURNAMENTS_UPDATED_EVENT));
      });
      setActionError(null);
      setActionNotice(null);
      return true;
    }

    const next = [created, ...tournaments];
    const ok = persistLocalTournaments(next);
    if (!ok) {
      setGlobalError(
        'Не удалось сохранить турнир: локальное хранилище недоступно или переполнено.'
      );
      return false;
    }
    setActionError(null);
    setActionNotice(null);
    return true;
  };

  const handleSelectTournament = (tournamentId: string) => {
    setActionError(null);
    setActionNotice(null);
    setSearchParams({id: tournamentId});
  };

  const handleBackToList = () => {
    setActionError(null);
    setActionNotice(null);
    setSearchParams({});
  };

  const updateSelectedTournamentAsAdmin = async (
    updater: (current: Tournament) =>
      | {ok: true; tournament: Tournament}
      | {ok: false; error: string},
    successMessage: string
  ) => {
    if (!selectedTournament || !isAdmin) return;
    setActionError(null);
    setActionNotice(null);

    const res = updater(selectedTournament);
    if (!res.ok) {
      setActionError(res.error);
      return;
    }

    if (isSupabaseConfigured && supabase) {
      const cloudRes = await updateSharedTournament(supabase, res.tournament);
      if (!cloudRes.ok) {
        setActionError(cloudRes.error);
        return;
      }
      setTournaments((prev) =>
        prev.map((t) => (t.id === cloudRes.data.id ? cloudRes.data : t))
      );
      window.dispatchEvent(new Event(TOURNAMENTS_UPDATED_EVENT));
      setActionNotice(successMessage);
      return;
    }

    const next = tournaments.map((t) =>
      t.id === res.tournament.id ? res.tournament : t
    );
    const saved = persistLocalTournaments(next);
    if (!saved) {
      setActionError(
        'Не удалось сохранить изменения: локальное хранилище недоступно или переполнено.'
      );
      return;
    }

    setActionNotice(successMessage);
  };

  const handleRegister = async () => {
    if (!selectedTournament) return;
    setActionError(null);
    setActionNotice(null);

    if (isSupabaseConfigured && supabase) {
      if (!isAuthenticated) {
        navigate('/login');
        return;
      }
      const res = await joinSharedTournament(supabase, selectedTournament.id);
      if (!res.ok) {
        setActionError(res.error);
        return;
      }
      setTournaments((prev) =>
        prev.map((t) => (t.id === res.data.id ? res.data : t))
      );
      window.dispatchEvent(new Event(TOURNAMENTS_UPDATED_EVENT));
      setActionNotice('Вы зарегистрированы в турнире.');
      return;
    }

    const res = registerParticipant(selectedTournament, {
      id: currentPlayerId,
      username: profile?.username ?? 'guest',
      displayName: profile?.displayName ?? 'Гость',
      avatarUrl: profile?.avatarUrl ?? '',
    });
    if (!res.ok) {
      setActionError(res.error);
      return;
    }
    const next = tournaments.map((t) =>
      t.id === res.tournament.id ? res.tournament : t
    );
    if (persistLocalTournaments(next)) {
      setActionNotice('Вы зарегистрированы в турнире.');
    }
  };

  const handleUnregister = async () => {
    if (!selectedTournament) return;
    setActionError(null);
    setActionNotice(null);

    if (isSupabaseConfigured && supabase) {
      if (!isAuthenticated) {
        navigate('/login');
        return;
      }
      const res = await leaveSharedTournament(supabase, selectedTournament.id);
      if (!res.ok) {
        setActionError(res.error);
        return;
      }
      setTournaments((prev) =>
        prev.map((t) => (t.id === res.data.id ? res.data : t))
      );
      window.dispatchEvent(new Event(TOURNAMENTS_UPDATED_EVENT));
      setActionNotice('Регистрация отменена.');
      return;
    }

    const res = unregisterParticipant(selectedTournament, currentPlayerId);
    if (!res.ok) {
      setActionError(res.error);
      return;
    }
    const next = tournaments.map((t) =>
      t.id === res.tournament.id ? res.tournament : t
    );
    if (persistLocalTournaments(next)) {
      setActionNotice('Регистрация отменена.');
    }
  };

  const handleStart = () => {
    void updateSelectedTournamentAsAdmin(
      (current) => startTournament(current),
      'Турнир запущен. Сетка и пары сформированы.'
    );
  };

  const handleCancel = () => {
    void updateSelectedTournamentAsAdmin(
      (current) => cancelTournament(current),
      'Турнир отменён.'
    );
  };

  const handleRecordMatchResult = (
    matchId: string,
    result: Exclude<TournamentMatchResult, 'bye'>
  ) => {
    void updateSelectedTournamentAsAdmin(
      (current) => recordMatchResult(current, matchId, result),
      'Результат партии зафиксирован.'
    );
  };

  const handlePlayMatch = useCallback(
    (matchId: string) => {
      if (!selectedTournament) return;
      navigate(
        `/play?tournament=${encodeURIComponent(selectedTournament.id)}&match=${encodeURIComponent(matchId)}`
      );
    },
    [selectedTournament, navigate]
  );

  const handleWatchMatch = useCallback(
    (matchId: string) => {
      if (!selectedTournament || selectedTournament.isLocal) return;
      navigate(
        `/play?spectateTournament=${encodeURIComponent(selectedTournament.id)}&match=${encodeURIComponent(matchId)}`
      );
    },
    [selectedTournament, navigate]
  );

  const handleResetFilters = () => {
    setStatusFilter('all');
    setFormatFilter('all');
  };

  return (
    <div className="space-y-3.5 sm:space-y-5">
      {selectedTournament ? (
        <TournamentDetails
          tournament={selectedTournament}
          currentUserId={currentPlayerId}
          isAdmin={isAdmin}
          actionError={actionError}
          actionNotice={actionNotice}
          onBack={handleBackToList}
          onRegister={() => void handleRegister()}
          onUnregister={() => void handleUnregister()}
          onStart={handleStart}
          onCancel={handleCancel}
          onPlayMatch={handlePlayMatch}
          onWatchMatch={!selectedTournament.isLocal ? handleWatchMatch : undefined}
          onRecordMatchResult={handleRecordMatchResult}
        />
      ) : (
        <>
          <TournamentHeader
            onCreateClick={handleOpenCreate}
            showCreateAction={isAdmin}
            isSharedMode={isSupabaseConfigured}
          />

          {globalError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-subcard bg-danger/10 border border-danger/30 px-3.5 py-2.5 text-[12.5px] text-[#f08b8b]"
            >
              <AlertCircle
                className="w-4 h-4 shrink-0 mt-0.5"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>{globalError}</span>
            </div>
          )}

          {tournaments.length > 0 && (
            <TournamentFilters
              statusFilter={statusFilter}
              onStatusFilterChange={setStatusFilter}
              formatFilter={formatFilter}
              onFormatFilterChange={setFormatFilter}
              counts={statusCounts}
            />
          )}

          {loadingCloud && tournaments.length === 0 ? (
            <p className="text-[13.5px] text-text-muted">Загрузка турниров...</p>
          ) : filteredTournaments.length === 0 ? (
            <TournamentEmptyState
              hasAnyTournaments={tournaments.length > 0}
              canCreate={isAdmin}
              onCreateClick={handleOpenCreate}
              onResetFilters={handleResetFilters}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4 items-stretch">
              {filteredTournaments.map((tournament) => (
                <TournamentCard
                  key={tournament.id}
                  tournament={tournament}
                  isRegistered={tournament.participants.some(
                    (p) => p.id === currentPlayerId
                  )}
                  onSelect={handleSelectTournament}
                />
              ))}
            </div>
          )}
        </>
      )}

      {isAdmin && (
        <CreateTournamentDialog
          open={createOpen}
          creatorId={currentPlayerId}
          onClose={() => setCreateOpen(false)}
          onCreate={handleCreateTournament}
        />
      )}
    </div>
  );
};
