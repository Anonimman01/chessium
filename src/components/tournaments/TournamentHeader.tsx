import React from 'react';
import {Plus} from 'lucide-react';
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
    <PageHeader
      title="Турниры"
      description="Создавайте и проводите локальные турниры Round Robin и Single Elimination."
      action={
        showCreateAction ? (
          <Button
            variant="primary"
            size="md"
            leftIcon={<Plus className="w-4 h-4" strokeWidth={2} aria-hidden="true" />}
            onClick={onCreateClick}
          >
            Создать турнир
          </Button>
        ) : undefined
      }
    />
  );
};
