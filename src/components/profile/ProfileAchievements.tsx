import React from 'react';
import {Award} from 'lucide-react';
import {Card, EmptyState} from '../ui';

export const ProfileAchievements: React.FC = () => {
  return (
    <Card
      as="section"
      aria-label="Достижения игрока"
      padding="md"
    >
      <div className="flex items-center gap-2 mb-2">
        <Award className="w-4 h-4 text-gold shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <h2 className="text-[15px] font-semibold text-text-primary">Достижения</h2>
      </div>

      <EmptyState
        compact
        headingAs="h3"
        icon={<Award className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
        title="Раздел в разработке"
        description="Достижения появятся здесь по мере развития Chessium"
      />
    </Card>
  );
};
