import React from 'react';
import {ArrowRight} from 'lucide-react';
import {Button, Card} from './ui';

interface AnalyzeBannerCardProps {
  onAnalyzeClick: () => void;
}

export const AnalyzeBannerCard: React.FC<AnalyzeBannerCardProps> = ({onAnalyzeClick}) => {
  return (
    <Card
      as="section"
      noPadding
      aria-label="Анализируйте свои партии"
      className="relative overflow-hidden min-h-[132px] sm:min-h-[172px] h-full flex items-center"
    >
      {/* Right-aligned Chess Artwork */}
      <div
        aria-hidden="true"
        className="absolute inset-y-0 right-0 w-[62%] pointer-events-none select-none"
      >
        <img
          src="/assets/chessium/analyze-chess.png"
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-right-bottom opacity-85"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-surface via-surface/80 via-[28%] to-transparent" />
      </div>

      {/* Left Copy & Action */}
      <div className="relative z-10 px-4 sm:px-6 py-3.5 sm:py-5 max-w-[280px]">
        <h2 className="text-[17px] sm:text-[18px] font-semibold leading-[1.22] tracking-[-0.015em] text-text-primary">
          Анализируйте
          <br />
          свои партии
        </h2>

        <p className="mt-1.5 sm:mt-2 text-[12px] sm:text-[12.5px] leading-[1.45] text-text-secondary">
          Разбор ошибок по нотации PGN и позициям FEN
        </p>

        <Button
          variant="secondary"
          size="md"
          onClick={onAnalyzeClick}
          className="mt-3 sm:mt-4"
          rightIcon={<ArrowRight className="w-3.5 h-3.5" strokeWidth={2} />}
        >
          Анализировать
        </Button>
      </div>
    </Card>
  );
};
