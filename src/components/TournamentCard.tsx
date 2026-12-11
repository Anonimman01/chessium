import React from 'react';
import {Check, Clock, Trophy, Users} from 'lucide-react';
import {formatParticipantCount} from '../utils/dashboardLogic';
import {KnightSilhouetteIcon} from './Icons';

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
    <section
      aria-label="Турнир недели"
      className="relative rounded-[14px] bg-[#14161b] border border-[#21242c] p-4 overflow-hidden flex flex-col justify-between"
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
          <Trophy className="w-3.5 h-3.5 text-[#d8b454]" strokeWidth={1.75} />
          <span className="text-[12px] font-medium text-[#d8b454]">Турнир недели</span>
        </div>

        {/* Title */}
        <h2 className="mt-1.5 text-[16.5px] font-semibold text-[#f3f4f6] tracking-[-0.015em] leading-snug">
          Весенний Марафон
        </h2>

        {/* Details */}
        <div className="mt-2.5 space-y-1.5 text-[12.5px] text-[#9ca3af]">
          <div className="flex items-center gap-2">
            <Clock className="w-3.5 h-3.5 text-[#7d8491] shrink-0" strokeWidth={1.75} />
            <span>До конца: 3 д. 12 ч.</span>
          </div>

          <div className="flex items-center gap-2">
            <Users className="w-3.5 h-3.5 text-[#7d8491] shrink-0" strokeWidth={1.75} />
            <span className="tabular-nums">
              {formatParticipantCount(participantCount)} участников
            </span>
          </div>
        </div>
      </div>

      {/* Gold CTA */}
      <button
        type="button"
        onClick={onToggleJoin}
        aria-pressed={joined}
        className={`relative z-10 mt-3.5 w-full h-[36px] rounded-lg text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
          joined
            ? 'bg-[#18221a] border border-[#2d4831] text-[#8cd184] hover:bg-[#1e2b20]'
            : 'bg-[#d8b454] hover:bg-[#e2be5f] text-[#15130d]'
        }`}
      >
        {joined ? (
          <>
            <Check className="w-3.5 h-3.5" strokeWidth={2} />
            <span>Вы участвуете</span>
          </>
        ) : (
          <span>Принять участие</span>
        )}
      </button>
    </section>
  );
};
