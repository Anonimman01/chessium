import React from 'react';
import {ArrowRight} from 'lucide-react';

interface AnalyzeBannerCardProps {
  onAnalyzeClick: () => void;
}

export const AnalyzeBannerCard: React.FC<AnalyzeBannerCardProps> = ({onAnalyzeClick}) => {
  return (
    <section
      aria-label="Анализируйте свои партии"
      className="relative rounded-[14px] bg-[#14161b] border border-[#21242c] overflow-hidden min-h-[172px] h-full flex items-center"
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
        <div className="absolute inset-0 bg-gradient-to-r from-[#14161b] via-[#14161b]/80 via-[28%] to-transparent" />
      </div>

      {/* Left Copy & Action */}
      <div className="relative z-10 px-5 sm:px-6 py-5 max-w-[280px]">
        <h2 className="text-[18px] font-semibold leading-[1.22] tracking-[-0.015em] text-[#f3f4f6]">
          Анализируйте
          <br />
          свои партии
        </h2>

        <p className="mt-2 text-[12.5px] leading-[1.45] text-[#9ca3af]">
          Разбор ошибок по нотации PGN и позициям FEN
        </p>

        <button
          type="button"
          onClick={onAnalyzeClick}
          className="mt-4 h-[36px] px-4 rounded-lg bg-[#e5e7eb] hover:bg-white text-[#101216] text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
        >
          <span>Анализировать</span>
          <ArrowRight className="w-3.5 h-3.5" strokeWidth={2} />
        </button>
      </div>
    </section>
  );
};
