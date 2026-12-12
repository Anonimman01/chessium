import React from 'react';
import {Info, Plus} from 'lucide-react';
import {PageHeader} from '../layout';
import {Button} from '../ui';

export interface TournamentHeaderProps {
  onCreateClick: () => void;
  showCreateAction?: boolean;
}

export const TournamentHeader: React.FC<TournamentHeaderProps> = ({
  onCreateClick,
  showCreateAction = true,
}) => {
  return (
    <div className="space-y-3">
      <PageHeader
        title="Турниры"
        description="Локальная основа турниров Chessium: создавайте сетки Round Robin и Single Elimination прямо в браузере."
        action={
          showCreateAction ? (
            <Button
              variant="primary"
              size="md"
              leftIcon={<Plus className="w-4 h-4" strokeWidth={2} />}
              onClick={onCreateClick}
            >
              Создать турнир
            </Button>
          ) : undefined
        }
      />

      <div
        role="note"
        className="flex items-start gap-2.5 rounded-subcard bg-surface border border-border-subtle px-3.5 py-2.5 text-[12.5px] text-text-secondary leading-relaxed"
      >
        <Info
          className="w-4 h-4 text-info shrink-0 mt-0.5"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <p className="min-w-0">
          <span className="font-medium text-text-primary">
            Локальный турнир — данные сохраняются только в этом браузере.
          </span>{' '}
          Онлайн-сервер, боты и автоматический подбор соперников пока не подключены.
          Очки турнира не влияют на рейтинг Elo.
        </p>
      </div>
    </div>
  );
};
