import React from 'react';
import {Plus} from 'lucide-react';
import {PageHeader} from '../layout';
import {Button} from '../ui';

export interface TournamentHeaderProps {
  onCreateClick: () => void;
  showCreateAction?: boolean;
  isSharedMode?: boolean;
}

export const TournamentHeader: React.FC<TournamentHeaderProps> = ({
  onCreateClick,
  showCreateAction = true,
  isSharedMode = false,
}) => {
  return (
    <PageHeader
      title="Турниры"
      description={
        isSharedMode
          ? 'Регистрируйтесь в общих турнирах Round Robin и Single Elimination и следите за сеткой.'
          : 'Создавайте и проводите локальные турниры Round Robin и Single Elimination.'
      }
      action={
        showCreateAction ? (
          <Button
            variant="primary"
            size="md"
            leftIcon={<Plus className="w-4 h-4" strokeWidth={2} aria-hidden="true" />}
            onClick={onCreateClick}
            className="w-full sm:w-auto"
          >
            Создать турнир
          </Button>
        ) : undefined
      }
    />
  );
};
