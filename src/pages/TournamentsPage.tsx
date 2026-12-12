import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {AlertCircle} from 'lucide-react';
import {useSearchParams} from 'react-router-dom';
import {
  PROFILE_STORAGE_KEY,
  PROFILE_UPDATED_EVENT,
  PlayerProfile,
  TOURNAMENTS_STORAGE_KEY,
  TOURNAMENTS_UPDATED_EVENT,
  Tournament,
  TournamentFilterFormat,
  TournamentFilterStatus,
  cancelTournament,
  filterTournaments,
  loadPlayerProfile,
  loadTournaments,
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

const LOCAL_PLAYER_ID = 'local-player';

export const TournamentsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [tournaments, setTournaments] = useState<Tournament[]>(() => loadTournaments());
  const [profile, setProfile] = useState<PlayerProfile>(() => loadPlayerProfile());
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

  useEffect(() => {
    const syncTournaments = () => {
      setTournaments(loadTournaments());
    };
    const syncProfile = () => {
      setProfile(loadPlayerProfile());
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === TOURNAMENTS_STORAGE_KEY) {
        syncTournaments();
      }
      if (event.key === null || event.key === PROFILE_STORAGE_KEY) {
        syncProfile();
      }
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener(TOURNAMENTS_UPDATED_EVENT, syncTournaments);
    window.addEventListener(PROFILE_UPDATED_EVENT, syncProfile);
    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(TOURNAMENTS_UPDATED_EVENT, syncTournaments);
      window.removeEventListener(PROFILE_UPDATED_EVENT, syncProfile);
    };
  }, []);

  const persistTournaments = useCallback((next: Tournament[]): boolean => {
    const ok = saveTournaments(next);
    if (!ok) {
      return false;
    }
    setTournaments(next);
    setGlobalError(null);
    window.dispatchEvent(new Event(TOURNAMENTS_UPDATED_EVENT));
    return true;
  }, []);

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
          t.createdBy === LOCAL_PLAYER_ID ||
          t.participants.some((p) => p.id === LOCAL_PLAYER_ID)
      ).length,
    };
  }, [tournaments, formatFilter]);

  const filteredTournaments = useMemo(
    () =>
      filterTournaments(tournaments, statusFilter, formatFilter, LOCAL_PLAYER_ID),
    [tournaments, statusFilter, formatFilter]
  );

  const selectedTournament = useMemo(
    () => (selectedId ? tournaments.find((t) => t.id === selectedId) ?? null : null),
    [selectedId, tournaments]
  );

  const handleOpenCreate = () => {
    setGlobalError(null);
    setCreateOpen(true);
  };

  const handleCreateTournament = (created: Tournament): boolean => {
    const next = [created, ...tournaments];
    const ok = persistTournaments(next);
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

  const updateSelectedTournament = (
    updater: (current: Tournament) =>
      | {ok: true; tournament: Tournament}
      | {ok: false; error: string},
    successMessage: string
  ) => {
    if (!selectedTournament) return;
    setActionError(null);
    setActionNotice(null);

    const res = updater(selectedTournament);
    if (!res.ok) {
      setActionError(res.error);
      return;
    }

    const next = tournaments.map((t) =>
      t.id === res.tournament.id ? res.tournament : t
    );
    const saved = persistTournaments(next);
    if (!saved) {
      setActionError(
        'Не удалось сохранить изменения: локальное хранилище недоступно или переполнено.'
      );
      return;
    }

    setActionNotice(successMessage);
  };

  const handleRegister = () => {
    updateSelectedTournament(
      (current) =>
        registerParticipant(current, {
          id: LOCAL_PLAYER_ID,
          username: profile.username,
          displayName: profile.displayName,
          avatarUrl: profile.avatarUrl,
        }),
      'Вы зарегистрированы в этом локальном турнире.'
    );
  };

  const handleUnregister = () => {
    updateSelectedTournament(
      (current) => unregisterParticipant(current, LOCAL_PLAYER_ID),
      'Регистрация отменена.'
    );
  };

  const handleStart = () => {
    updateSelectedTournament(
      (current) => startTournament(current),
      'Турнир запущен. Сетка и пары сформированы.'
    );
  };

  const handleCancel = () => {
    updateSelectedTournament(
      (current) => cancelTournament(current),
      'Турнир отменён.'
    );
  };

  const handleResetFilters = () => {
    setStatusFilter('all');
    setFormatFilter('all');
  };

  return (
    <div className="space-y-5">
      {selectedTournament ? (
        <TournamentDetails
          tournament={selectedTournament}
          currentUserId={LOCAL_PLAYER_ID}
          actionError={actionError}
          actionNotice={actionNotice}
          onBack={handleBackToList}
          onRegister={handleRegister}
          onUnregister={handleUnregister}
          onStart={handleStart}
          onCancel={handleCancel}
        />
      ) : (
        <>
          <TournamentHeader onCreateClick={handleOpenCreate} />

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

          {filteredTournaments.length === 0 ? (
            <TournamentEmptyState
              hasAnyTournaments={tournaments.length > 0}
              onCreateClick={handleOpenCreate}
              onResetFilters={handleResetFilters}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-stretch">
              {filteredTournaments.map((tournament) => (
                <TournamentCard
                  key={tournament.id}
                  tournament={tournament}
                  isRegistered={tournament.participants.some(
                    (p) => p.id === LOCAL_PLAYER_ID
                  )}
                  onSelect={handleSelectTournament}
                />
              ))}
            </div>
          )}
        </>
      )}

      <CreateTournamentDialog
        open={createOpen}
        creatorId={LOCAL_PLAYER_ID}
        onClose={() => setCreateOpen(false)}
        onCreate={handleCreateTournament}
      />
    </div>
  );
};
