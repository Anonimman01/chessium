import React, {useEffect, useState} from 'react';
import {Check, Swords, Trophy, X} from 'lucide-react';
import {Button} from '../ui';
import {
  ChessiumNotificationItem,
  dismissNotificationToast,
  markNotificationRead,
  subscribeNotificationToasts,
} from '../../utils/notificationCenter';

interface NotificationToastHostProps {
  onNavigate: (url: string) => void;
  onDeclineChallenge?: (item: ChessiumNotificationItem) => void;
}

export const NotificationToastHost: React.FC<NotificationToastHostProps> = ({
  onNavigate,
  onDeclineChallenge,
}) => {
  const [toasts, setToasts] = useState<ChessiumNotificationItem[]>([]);

  useEffect(() => {
    return subscribeNotificationToasts(setToasts);
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Оперативные уведомления"
      className="fixed z-50 left-2.5 right-2.5 bottom-[calc(72px+env(safe-area-inset-bottom))] md:left-auto md:right-5 md:bottom-5 md:w-[360px] flex flex-col gap-2 pointer-events-none"
    >
      {toasts.map((item) => {
        const isChallenge = item.kind === 'challenge' && Boolean(item.challenge);
        const isTournament =
          item.kind === 'tournament_match' || item.kind === 'tournament_result';

        return (
          <div
            key={item.id}
            role="status"
            className="pointer-events-auto rounded-card bg-surface/98 backdrop-blur-md border border-border-strong shadow-2xl p-3.5 space-y-2.5"
          >
            <div className="flex items-start gap-2.5">
              <span
                aria-hidden="true"
                className={`w-9 h-9 rounded-subcard border flex items-center justify-center shrink-0 ${
                  isTournament
                    ? 'bg-elevated border-border-strong text-gold'
                    : 'bg-accent-surface border-border-accent text-accent-text'
                }`}
              >
                {isTournament ? (
                  <Trophy className="w-4 h-4" strokeWidth={1.9} />
                ) : (
                  <Swords className="w-4 h-4" strokeWidth={1.9} />
                )}
              </span>

              <div className="min-w-0 flex-1">
                <div className="text-[13.5px] font-semibold text-text-primary leading-snug">
                  {item.title}
                </div>
                <p className="mt-0.5 text-[12px] text-text-secondary leading-snug">
                  {item.body}
                </p>
              </div>

              <button
                type="button"
                onClick={() => dismissNotificationToast(item.id)}
                aria-label="Закрыть уведомление"
                className="w-8 h-8 -mr-1 -mt-1 rounded-control flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-elevated transition-colors cursor-pointer shrink-0 focus-ring touch-target"
              >
                <X className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>

            {isChallenge && item.challenge ? (
              <div className="flex items-center gap-2 pt-0.5">
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  fullWidth
                  onClick={() => {
                    markNotificationRead(item.id);
                    onNavigate(`/play?room=${encodeURIComponent(item.challenge!.roomId)}`);
                  }}
                  leftIcon={<Check className="w-3.5 h-3.5" strokeWidth={2.2} />}
                >
                  Принять
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  fullWidth
                  onClick={() => {
                    markNotificationRead(item.id);
                    onDeclineChallenge?.(item);
                  }}
                  leftIcon={<X className="w-3.5 h-3.5" strokeWidth={2} />}
                >
                  Отклонить
                </Button>
              </div>
            ) : item.actionUrl ? (
              <div className="flex items-center justify-end gap-2 pt-0.5">
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    markNotificationRead(item.id);
                    onNavigate(item.actionUrl!);
                  }}
                >
                  {item.actionLabel ?? 'Открыть'}
                </Button>
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
};
