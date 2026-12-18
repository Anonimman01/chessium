import React, {useEffect, useMemo, useState} from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  Calendar,
  CheckCircle2,
  Clock,
  Play,
  Swords,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  TOURNAMENT_STATUS_META,
  Tournament,
  TournamentMatchResult,
  getTournamentFormatMeta,
} from '../../chess';
import {Badge, Button, Card} from '../ui';
import {TournamentParticipants} from './TournamentParticipants';
import {TournamentStandings} from './TournamentStandings';

export interface TournamentDetailsProps {
  tournament: Tournament;
  currentUserId: string;
  isAdmin?: boolean;
  actionError: string | null;
  actionNotice: string | null;
  onBack: () => void;
  onRegister: () => void;
  onUnregister: () => void;
  onStart: () => void;
  onCancel: () => void;
  onPlayMatch?: (matchId: string) => void;
  onWatchMatch?: (matchId: string) => void;
  onRecordMatchResult?: (
    matchId: string,
    result: Exclude<TournamentMatchResult, 'bye'>
  ) => void;
}

function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '—';
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ts));
}

export const TournamentDetails: React.FC<TournamentDetailsProps> = ({
  tournament,
  currentUserId,
  isAdmin = false,
  actionError,
  actionNotice,
  onBack,
  onRegister,
  onUnregister,
  onStart,
  onCancel,
  onPlayMatch,
  onWatchMatch,
  onRecordMatchResult,
}) => {
  const [confirmCancel, setConfirmCancel] = useState(false);

  useEffect(() => {
    setConfirmCancel(false);
  }, [tournament.id, tournament.status]);

  const statusMeta = TOURNAMENT_STATUS_META[tournament.status];
  const formatMeta = getTournamentFormatMeta(tournament.format);
  const isRegistered = tournament.participants.some((p) => p.id === currentUserId);
  const isFull = tournament.participants.length >= tournament.maxParticipants;
  const isClosed =
    tournament.status === 'completed' || tournament.status === 'cancelled';

  const canRegister =
    tournament.status === 'registration' &&
    tournament.allowRegistration &&
    !isRegistered &&
    !isFull;

  const canUnregister =
    isRegistered &&
    (tournament.status === 'registration' || tournament.status === 'upcoming');

  const canStart =
    tournament.status === 'registration' || tournament.status === 'upcoming';

  const canCancel = !isClosed;

  const activeUserMatch = useMemo(() => {
    if (
      tournament.status !== 'in_progress' ||
      !currentUserId ||
      currentUserId === 'guest'
    ) {
      return null;
    }
    for (const round of tournament.rounds) {
      for (const match of round.matches) {
        if (
          !match.isBye &&
          match.result === null &&
          match.whiteId &&
          match.blackId &&
          (match.whiteId === currentUserId || match.blackId === currentUserId)
        ) {
          const isWhite = match.whiteId === currentUserId;
          const opponentId = isWhite ? match.blackId : match.whiteId;
          const opponentName =
            tournament.participants.find((p) => p.id === opponentId)
              ?.displayName ?? 'Соперник';
          return {
            roundName: round.name,
            match,
            myColorLabel: isWhite ? 'Белые' : 'Чёрные',
            opponentName,
          };
        }
      }
    }
    return null;
  }, [
    tournament.status,
    tournament.rounds,
    tournament.participants,
    currentUserId,
  ]);

  return (
    <div className="space-y-4">
      <div>
        <Button
          variant="ghost"
          size="sm"
          leftIcon={<ArrowLeft className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />}
          onClick={onBack}
        >
          К списку турниров
        </Button>
      </div>

      <Card padding="lg" className="space-y-3.5 sm:space-y-4 p-4 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={statusMeta.badgeVariant}>{statusMeta.label}</Badge>
              <span className="text-[12.5px] text-text-muted">
                {formatMeta.label} · {tournament.isLocal ? 'Локальный' : 'Общий'}
              </span>
            </div>

            <h1 className="text-h2 text-text-primary break-words">{tournament.name}</h1>

            {tournament.description ? (
              <p className="text-[13.5px] text-text-secondary leading-relaxed max-w-[70ch] break-words">
                {tournament.description}
              </p>
            ) : (
              <p className="text-[13px] text-text-muted italic">Описание не указано</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canRegister && (
              <Button
                variant="primary"
                size="sm"
                leftIcon={<UserPlus className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />}
                onClick={onRegister}
              >
                Зарегистрироваться
              </Button>
            )}

            {canUnregister && (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<UserMinus className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />}
                onClick={onUnregister}
              >
                Отменить регистрацию
              </Button>
            )}

            {isAdmin && canStart && (
              <Button
                variant="subtle"
                size="sm"
                leftIcon={<Play className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />}
                onClick={onStart}
              >
                Начать турнир
              </Button>
            )}

            {isAdmin && canCancel && !confirmCancel && (
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<Ban className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />}
                onClick={() => setConfirmCancel(true)}
              >
                Отменить турнир
              </Button>
            )}

            {isAdmin && canCancel && confirmCancel && (
              <div className="inline-flex flex-wrap items-center gap-1.5 rounded-control bg-danger/10 border border-danger/30 px-2.5 py-1">
                <span className="text-[12px] text-[#f08b8b] whitespace-nowrap">
                  Отменить турнир?
                </span>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    setConfirmCancel(false);
                    onCancel();
                  }}
                >
                  Да
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmCancel(false)}
                >
                  Нет
                </Button>
              </div>
            )}
          </div>
        </div>

        {actionError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-subcard bg-danger/10 border border-danger/30 px-3.5 py-2.5 text-[12.5px] text-[#f08b8b] leading-relaxed"
          >
            <AlertCircle
              className="w-4 h-4 shrink-0 mt-0.5"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>{actionError}</span>
          </div>
        )}

        {actionNotice && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-subcard bg-success-surface border border-border-success px-3.5 py-2.5 text-[12.5px] text-success-text leading-relaxed"
          >
            <CheckCircle2
              className="w-4 h-4 shrink-0 mt-0.5"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>{actionNotice}</span>
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3 pt-3 border-t border-border-subtle">
          <div className="rounded-subcard bg-sidebar border border-border-subtle p-2.5 sm:p-3 space-y-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-[11.5px] text-text-muted">
              <Clock className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              Контроль
            </span>
            <p className="text-[13.5px] sm:text-[14px] font-semibold font-mono tabular-nums text-text-primary">
              {tournament.timeControl.displayTime}{' '}
              <span className="font-sans font-normal text-[11.5px] sm:text-[12px] text-text-muted">
                {tournament.timeControl.label}
              </span>
            </p>
          </div>

          <div className="rounded-subcard bg-sidebar border border-border-subtle p-2.5 sm:p-3 space-y-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-[11.5px] text-text-muted">
              <Users className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              Участники
            </span>
            <p className="text-[13.5px] sm:text-[14px] font-semibold font-mono tabular-nums text-text-primary">
              {tournament.participants.length} / {tournament.maxParticipants}
            </p>
          </div>

          <div className="rounded-subcard bg-sidebar border border-border-subtle p-2.5 sm:p-3 space-y-1">
            <span className="text-[11px] sm:text-[11.5px] text-text-muted block">Ваше участие</span>
            <p
              className={`text-[12.5px] sm:text-[13px] font-medium ${
                isRegistered ? 'text-accent-text' : 'text-text-secondary'
              }`}
            >
              {isRegistered
                ? 'Вы зарегистрированы'
                : tournament.status === 'upcoming' || !tournament.allowRegistration
                  ? 'Регистрация закрыта'
                  : 'Не зарегистрированы'}
            </p>
          </div>

          <div className="rounded-subcard bg-sidebar border border-border-subtle p-2.5 sm:p-3 space-y-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-[11.5px] text-text-muted">
              <Calendar className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              {tournament.startedAt ? 'Начало' : 'Создан'}
            </span>
            <p className="text-[12px] sm:text-[12.5px] font-medium text-text-primary tabular-nums">
              {formatDateTime(tournament.startedAt ?? tournament.createdAt)}
            </p>
          </div>
        </div>

        <p className="text-[12px] text-text-muted leading-relaxed">
          {tournament.isLocal
            ? 'Локальный турнир — данные сохраняются только в этом браузере. Очки турнира не влияют на рейтинг Elo.'
            : 'Общий клубный турнир — участники играют партии онлайн прямо из сетки или расписания, а результат и PGN фиксируются автоматически (очки не влияют на Elo).'}
        </p>
      </Card>

      {activeUserMatch && onPlayMatch && (
        <Card
          padding="md"
          className="border-border-accent bg-accent-surface/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="min-w-0 space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-accent-text">
              <Swords className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Ваш текущий матч · {activeUserMatch.roundName}</span>
            </div>
            <p className="text-[13.5px] font-medium text-text-primary">
              Соперник: <span className="font-semibold">{activeUserMatch.opponentName}</span> ·
              Ваш цвет: <span className="font-semibold">{activeUserMatch.myColorLabel}</span> ·{' '}
              <span className="font-mono">{tournament.timeControl.displayTime}</span>
            </p>
          </div>
          <Button
            variant="primary"
            size="md"
            onClick={() => onPlayMatch(activeUserMatch.match.id)}
            leftIcon={<Play className="w-4 h-4" fill="currentColor" strokeWidth={1.5} />}
            className="shrink-0"
          >
            Играть партию онлайн
          </Button>
        </Card>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className="xl:col-span-5 min-w-0">
          <TournamentParticipants
            participants={tournament.participants}
            maxParticipants={tournament.maxParticipants}
            currentUserId={currentUserId}
          />
        </div>
        <div className="xl:col-span-7 min-w-0">
          <TournamentStandings
            tournament={tournament}
            currentUserId={currentUserId}
            isAdmin={isAdmin}
            onPlayMatch={onPlayMatch}
            onWatchMatch={onWatchMatch}
            onRecordMatchResult={onRecordMatchResult}
          />
        </div>
      </div>
    </div>
  );
};
