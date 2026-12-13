import React, {useEffect, useMemo, useState} from 'react';
import {ArrowRight, Check, Clock, Trophy, Users} from 'lucide-react';
import {
  TOURNAMENTS_UPDATED_EVENT,
  TOURNAMENT_STATUS_META,
  Tournament,
  getTournamentFormatMeta,
  getTournamentsStorageKey,
  loadTournaments,
  registerParticipant,
  saveTournaments,
  unregisterParticipant,
} from '../chess';
import {useAuth} from '../contexts/AuthContext';
import {usePlayerProfile} from '../hooks';
import {formatParticipantCount} from '../utils/dashboardLogic';
import {KnightSilhouetteIcon} from './Icons';
import {Badge, Button, Card} from './ui';

interface TournamentCardProps {
  onOpenTournaments: () => void;
}

function selectFeaturedTournament(
  tournaments: readonly Tournament[]
): Tournament | null {
  if (tournaments.length === 0) return null;
  const priorityOrder = ['in_progress', 'registration', 'upcoming', 'completed', 'cancelled'] as const;
  for (const status of priorityOrder) {
    const match = tournaments.find((t) => t.status === status);
    if (match) return match;
  }
  return tournaments[0];
}

export const TournamentCard: React.FC<TournamentCardProps> = ({
  onOpenTournaments,
}) => {
  const {authStatus, user} = useAuth();
  const isAuthenticated = authStatus === 'authenticated' && Boolean(user);
  const tournamentScopeKey = useMemo(() => {
    if (authStatus === 'loading' || authStatus === 'error') return null;
    if (isAuthenticated && user) return `user:${user.id}`;
    return 'guest';
  }, [authStatus, isAuthenticated, user]);
  const currentPlayerId = user?.id ?? 'guest';

  const [tournaments, setTournaments] = useState<Tournament[]>(() =>
    tournamentScopeKey ? loadTournaments(undefined, tournamentScopeKey) : []
  );
  const profile = usePlayerProfile();

  useEffect(() => {
    setTournaments(
      tournamentScopeKey ? loadTournaments(undefined, tournamentScopeKey) : []
    );
  }, [tournamentScopeKey]);

  useEffect(() => {
    if (!tournamentScopeKey) return;
    const expectedKey = getTournamentsStorageKey(tournamentScopeKey);
    const sync = () => setTournaments(loadTournaments(undefined, tournamentScopeKey));
    const handleStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === expectedKey) {
        sync();
      }
    };
    window.addEventListener(TOURNAMENTS_UPDATED_EVENT, sync);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(TOURNAMENTS_UPDATED_EVENT, sync);
      window.removeEventListener('storage', handleStorage);
    };
  }, [tournamentScopeKey]);

  const featured = useMemo(
    () => selectFeaturedTournament(tournaments),
    [tournaments]
  );

  if (!featured) {
    return (
      <Card
        as="section"
        padding="sm"
        aria-label="Турниры"
        className="relative overflow-hidden flex flex-col justify-between"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-3 top-2 w-[108px] h-[116px] text-[#242831]/55 flex items-center justify-center"
        >
          <KnightSilhouetteIcon className="w-[100px] h-[100px]" />
        </div>

        <div className="relative z-10">
          <div className="flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5 text-gold" strokeWidth={1.75} aria-hidden="true" />
            <span className="text-[12px] font-medium text-gold">Турниры</span>
          </div>

          <h2 className="mt-1.5 text-[16px] font-semibold text-text-primary tracking-[-0.015em] leading-snug">
            Нет активных турниров
          </h2>

          <p className="mt-2 text-[12.5px] text-text-muted leading-relaxed">
            Создайте турнир по круговой или олимпийской системе в разделе турниров.
          </p>
        </div>

        <Button
          variant="secondary"
          size="md"
          fullWidth
          onClick={onOpenTournaments}
          rightIcon={<ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />}
          className="relative z-10 mt-3.5"
        >
          Перейти к турнирам
        </Button>
      </Card>
    );
  }

  const statusMeta = TOURNAMENT_STATUS_META[featured.status];
  const formatMeta = getTournamentFormatMeta(featured.format);
  const isJoined = featured.participants.some((p) => p.id === currentPlayerId);
  const canJoinOrLeave =
    featured.status === 'registration' &&
    featured.allowRegistration &&
    (isJoined || featured.participants.length < featured.maxParticipants);

  const handleToggleJoin = () => {
    if (!tournamentScopeKey) return;
    const res = isJoined
      ? unregisterParticipant(featured, currentPlayerId)
      : registerParticipant(featured, {
          id: currentPlayerId,
          username: profile?.username ?? 'guest',
          displayName: profile?.displayName ?? 'Гость',
          avatarUrl: profile?.avatarUrl ?? '',
        });

    if (!res.ok) return;

    const next = tournaments.map((t) =>
      t.id === featured.id ? res.tournament : t
    );
    if (saveTournaments(next, Date.now(), undefined, tournamentScopeKey)) {
      setTournaments(next);
      window.dispatchEvent(new Event(TOURNAMENTS_UPDATED_EVENT));
    }
  };

  return (
    <Card
      as="section"
      padding="sm"
      aria-label={`Турнир: ${featured.name}`}
      className="relative overflow-hidden flex flex-col justify-between"
    >
      {/* Subtle Right Chess Knight Watermark */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-3 top-2 w-[108px] h-[116px] text-[#242831]/55 flex items-center justify-center"
      >
        <KnightSilhouetteIcon className="w-[100px] h-[100px]" />
      </div>

      <div className="relative z-10">
        {/* Kicker + Status */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Trophy className="w-3.5 h-3.5 text-gold shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="text-[12px] font-medium text-gold truncate">
              Турнир
            </span>
          </div>
          <Badge variant={statusMeta.badgeVariant} size="sm">
            {statusMeta.label}
          </Badge>
        </div>

        {/* Title */}
        <h2 className="mt-1.5 text-[16px] font-semibold text-text-primary tracking-[-0.015em] leading-snug truncate">
          {featured.name}
        </h2>

        {/* Details */}
        <div className="mt-2.5 space-y-1.5 text-[12.5px] text-text-secondary">
          <div className="flex items-center gap-2">
            <Clock className="w-3.5 h-3.5 text-text-muted shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="truncate">
              {featured.timeControl.displayTime} · {formatMeta.label}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Users className="w-3.5 h-3.5 text-text-muted shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="tabular-nums">
              {formatParticipantCount(featured.participants.length)} /{' '}
              {featured.maxParticipants} участников
            </span>
          </div>
        </div>
      </div>

      {/* Action CTA */}
      <div className="relative z-10 mt-3.5 space-y-1.5">
        {canJoinOrLeave ? (
          <Button
            variant={isJoined ? 'subtle' : 'gold'}
            size="md"
            fullWidth
            onClick={handleToggleJoin}
            aria-pressed={isJoined}
            leftIcon={isJoined ? <Check className="w-3.5 h-3.5" strokeWidth={2} /> : undefined}
          >
            {isJoined ? 'Вы участвуете' : 'Принять участие'}
          </Button>
        ) : (
          <Button
            variant="secondary"
            size="md"
            fullWidth
            onClick={onOpenTournaments}
            rightIcon={<ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />}
          >
            Открыть турнир
          </Button>
        )}

        {canJoinOrLeave && (
          <button
            type="button"
            onClick={onOpenTournaments}
            className="w-full text-center text-[11.5px] font-medium text-text-muted hover:text-text-primary transition-colors cursor-pointer py-0.5 focus-ring rounded-sm touch-target"
          >
            Подробнее в разделе турниров
          </button>
        )}
      </div>
    </Card>
  );
};
