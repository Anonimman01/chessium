import React from 'react';
import {Calendar, ChevronRight, Clock, HardDrive, Users} from 'lucide-react';
import {
  TOURNAMENT_STATUS_META,
  Tournament,
  getTournamentFormatMeta,
} from '../../chess';
import {Badge, Button, Card} from '../ui';

export interface TournamentCardProps {
  tournament: Tournament;
  isRegistered: boolean;
  onSelect: (tournamentId: string) => void;
}

function formatShortDate(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '—';
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(ts));
}

export const TournamentCard: React.FC<TournamentCardProps> = ({
  tournament,
  isRegistered,
  onSelect,
}) => {
  const statusMeta = TOURNAMENT_STATUS_META[tournament.status];
  const formatMeta = getTournamentFormatMeta(tournament.format);
  const dateLabel = tournament.startedAt ? 'Старт' : 'Создан';
  const dateValue = formatShortDate(tournament.startedAt ?? tournament.createdAt);

  return (
    <Card
      as="article"
      variant="interactive"
      padding="md"
      className="flex flex-col gap-3 min-w-0 h-full"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant={statusMeta.badgeVariant}>{statusMeta.label}</Badge>
        <Badge variant="default">{formatMeta.label}</Badge>
        <Badge
          variant="default"
          icon={<HardDrive className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />}
        >
          Локальный
        </Badge>
      </div>

      <div className="min-w-0 space-y-1">
        <h2 className="text-[15px] font-semibold text-text-primary leading-snug break-words">
          {tournament.name}
        </h2>
        {tournament.description ? (
          <p className="text-[12.5px] text-text-muted leading-relaxed line-clamp-2 break-words">
            {tournament.description}
          </p>
        ) : (
          <p className="text-[12.5px] text-text-muted/80 italic">
            Без описания
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-2 border-t border-border-subtle text-[12px] text-text-secondary">
        <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <Clock
            className="w-3.5 h-3.5 text-text-muted shrink-0"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span className="font-mono tabular-nums text-text-primary">
            {tournament.timeControl.displayTime}
          </span>
          <span className="text-text-muted">{tournament.timeControl.label}</span>
        </div>

        <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <Users
            className="w-3.5 h-3.5 text-text-muted shrink-0"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span className="tabular-nums text-text-primary">
            {tournament.participants.length} / {tournament.maxParticipants}
          </span>
        </div>

        <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <Calendar
            className="w-3.5 h-3.5 text-text-muted shrink-0"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span className="text-text-muted">
            {dateLabel}: {dateValue}
          </span>
        </div>
      </div>

      <div className="mt-auto pt-2 flex items-center justify-between gap-2">
        <div className="text-[12px] min-w-0 truncate">
          {isRegistered ? (
            <span className="font-medium text-accent-text">Вы участвуете</span>
          ) : (
            <span className="text-text-muted">Не зарегистрированы</span>
          )}
        </div>

        <Button
          variant="secondary"
          size="sm"
          rightIcon={<ChevronRight className="w-3.5 h-3.5" strokeWidth={2} />}
          onClick={() => onSelect(tournament.id)}
        >
          Подробнее
        </Button>
      </div>
    </Card>
  );
};
