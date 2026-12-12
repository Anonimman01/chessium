import React from 'react';
import {Check, Clock, Trophy, Users} from 'lucide-react';
import {formatParticipantCount} from '../utils/dashboardLogic';
import {KnightSilhouetteIcon} from './Icons';
import {Button, Card} from './ui';

interface TournamentCardProps {
  participantCount: number;
  joined: boolean;
  onToggleJoin: () => void;
}

export const TournamentCard: React.FC<TournamentCardProps> = ({
  participantCount,
  joined,
  onToggleJoin,
}) => {
  return (
    <Card
      as="section"
      padding="sm"
      aria-label="Турнир недели"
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
        {/* Kicker */}
        <div className="flex items-center gap-1.5">
          <Trophy className="w-3.5 h-3.5 text-gold" strokeWidth={1.75} />
          <span className="text-[12px] font-medium text-gold">Турнир недели</span>
        </div>

        {/* Title */}
        <h2 className="mt-1.5 text-[16.5px] font-semibold text-text-primary tracking-[-0.015em] leading-snug">
          Весенний Марафон
        </h2>

        {/* Details */}
        <div className="mt-2.5 space-y-1.5 text-[12.5px] text-text-secondary">
          <div className="flex items-center gap-2">
            <Clock className="w-3.5 h-3.5 text-text-muted shrink-0" strokeWidth={1.75} />
            <span>До конца: 3 д. 12 ч.</span>
          </div>

          <div className="flex items-center gap-2">
            <Users className="w-3.5 h-3.5 text-text-muted shrink-0" strokeWidth={1.75} />
            <span className="tabular-nums">
              {formatParticipantCount(participantCount)} участников
            </span>
          </div>
        </div>
      </div>

      {/* Gold CTA */}
      <Button
        variant={joined ? 'subtle' : 'gold'}
        size="md"
        fullWidth
        onClick={onToggleJoin}
        aria-pressed={joined}
        className="relative z-10 mt-3.5"
        leftIcon={joined ? <Check className="w-3.5 h-3.5" strokeWidth={2} /> : undefined}
      >
        {joined ? 'Вы участвуете' : 'Принять участие'}
      </Button>
    </Card>
  );
};
