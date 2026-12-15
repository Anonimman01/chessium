import React from 'react';
import {Users} from 'lucide-react';
import {Link} from 'react-router-dom';
import {TournamentParticipant} from '../../chess';
import {Avatar, Badge, Card, EmptyState} from '../ui';

export interface TournamentParticipantsProps {
  participants: readonly TournamentParticipant[];
  maxParticipants: number;
  currentUserId: string;
}

function formatJoinedDate(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '—';
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ts));
}

export const TournamentParticipants: React.FC<TournamentParticipantsProps> = ({
  participants,
  maxParticipants,
  currentUserId,
}) => {
  return (
    <Card as="section" padding="md" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Users
            className="w-4 h-4 text-text-muted shrink-0"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <h2 className="text-[15px] font-semibold text-text-primary">Участники</h2>
        </div>
        <span className="text-[12.5px] font-mono tabular-nums text-text-muted">
          {participants.length} / {maxParticipants}
        </span>
      </div>

      {participants.length === 0 ? (
        <EmptyState
          compact
          headingAs="h3"
          icon={<Users className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />}
          title="Участников пока нет"
          description="Зарегистрируйтесь, чтобы занять место в списке. В локальном режиме сейчас доступен один локальный профиль."
        />
      ) : (
        <ul className="divide-y divide-border-subtle border border-border-subtle rounded-subcard overflow-hidden bg-sidebar/50">
          {participants.map((p) => {
            const isCurrent = p.id === currentUserId;
            return (
              <li
                key={p.id}
                className={`flex items-center justify-between gap-3 px-3.5 py-2.5 ${
                  isCurrent ? 'bg-accent-surface/50' : ''
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-6 text-[12px] font-mono tabular-nums text-text-muted shrink-0">
                    #{p.seed}
                  </span>
                  <Avatar src={p.avatarUrl} name={p.displayName} size="md" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <Link
                        to={
                          isCurrent
                            ? '/profile'
                            : `/player/${encodeURIComponent(p.username || p.displayName)}`
                        }
                        state={
                          isCurrent
                            ? undefined
                            : {
                                opponentId: p.id,
                                opponentName: p.displayName,
                                username: p.username,
                                avatarUrl: p.avatarUrl,
                              }
                        }
                        className="text-[13px] font-medium text-text-primary hover:text-accent-text transition-colors truncate"
                      >
                        {p.displayName}
                      </Link>
                      {isCurrent && <Badge variant="success">Вы</Badge>}
                    </div>
                    <p className="text-[12px] text-text-muted truncate">@{p.username}</p>
                  </div>
                </div>

                <span className="hidden sm:inline text-[11.5px] text-text-muted tabular-nums shrink-0">
                  {formatJoinedDate(p.joinedAt)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
};
