import React from 'react';
import {Plus, RotateCcw, Trophy} from 'lucide-react';
import {Button, Card, EmptyState} from '../ui';

export interface TournamentEmptyStateProps {
  hasAnyTournaments: boolean;
  onCreateClick: () => void;
  onResetFilters: () => void;
}

export const TournamentEmptyState: React.FC<TournamentEmptyStateProps> = ({
  hasAnyTournaments,
  onCreateClick,
  onResetFilters,
}) => {
  return (
    <Card padding="lg">
      {hasAnyTournaments ? (
        <EmptyState
          icon={<Trophy className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
          title="Нет турниров по выбранным фильтрам"
          description="Попробуйте выбрать другой статус или формат, чтобы увидеть сохранённые локальные турниры."
          action={
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<RotateCcw className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />}
              onClick={onResetFilters}
            >
              Сбросить фильтры
            </Button>
          }
        />
      ) : (
        <EmptyState
          icon={<Trophy className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
          title="Пока нет турниров"
          description="Создай локальный турнир или дождись появления серверных турниров"
          action={
            <Button
              variant="primary"
              size="md"
              leftIcon={<Plus className="w-4 h-4" strokeWidth={2} aria-hidden="true" />}
              onClick={onCreateClick}
            >
              Создать турнир
            </Button>
          }
        />
      )}
    </Card>
  );
};
