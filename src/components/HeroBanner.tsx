import React from 'react';
import {BarChart3, ChevronRight, Play} from 'lucide-react';
import {HeroSlide} from '../utils/dashboardLogic';

interface HeroBannerProps {
  slides: HeroSlide[];
  activeSlideIndex: number;
  onSelectSlide: (index: number) => void;
  onStartGame: () => void;
  onTrainClick: () => void;
}

export const HeroBanner: React.FC<HeroBannerProps> = ({
  slides,
  activeSlideIndex,
  onSelectSlide,
  onStartGame,
  onTrainClick,
}) => {
  const slide = slides[activeSlideIndex] ?? slides[0];

  return (
    <section
      aria-label="Приветствие Chessium"
      className="relative rounded-[14px] bg-[#14161b] border border-[#21242c] overflow-hidden min-h-[250px] lg:h-[292px] flex flex-col justify-center"
    >
      {/* Right-aligned Chess Scene Artwork */}
      <div
        aria-hidden="true"
        className="absolute inset-y-0 right-0 w-[64%] sm:w-[58%] pointer-events-none select-none"
      >
        <img
          src="/assets/chessium/hero-chess.png"
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center opacity-90"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#14161b] via-[#14161b]/80 via-[32%] to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#14161b]/70 via-transparent to-[#14161b]/30" />
      </div>

      {/* Left Typography & CTAs */}
      <div className="relative z-10 px-5 sm:px-7 py-6 max-w-[490px]">
        <h1 className="text-[23px] sm:text-[30px] xl:text-[34px] font-semibold leading-[1.15] tracking-[-0.025em] text-[#f3f4f6]">
          {slide.titleTop}
          <br />
          <span>в </span>
          <span className="text-[#59b150]">{slide.titleBrand}</span>
          <span>{slide.titleSuffix}</span>
        </h1>

        <p className="mt-2.5 text-[14px] text-[#9ca3af] font-normal">
          {slide.subtitle}
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onStartGame}
            className="h-[42px] px-5 rounded-lg bg-[#4e9f45] hover:bg-[#58af4e] active:scale-[0.99] text-white text-[14px] font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Play className="w-4 h-4 fill-current" strokeWidth={1.75} />
            <span>Начать игру</span>
            <ChevronRight className="w-4 h-4 -mr-0.5 opacity-90" strokeWidth={2} />
          </button>

          <button
            type="button"
            onClick={onTrainClick}
            className="h-[42px] px-4 rounded-lg bg-[#191c22]/95 hover:bg-[#20242c] border border-[#2a2e38] text-[#e5e7eb] text-[13.5px] font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            <BarChart3 className="w-4 h-4 text-[#9ca3af]" strokeWidth={1.75} />
            <span>Тренировка</span>
          </button>
        </div>
      </div>

      {/* Carousel Pagination Dots */}
      <div
        role="tablist"
        aria-label="Слайды"
        className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1.5"
      >
        {slides.map((s, idx) => {
          const isCurrent = idx === activeSlideIndex;
          return (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={isCurrent}
              aria-label={`Слайд ${idx + 1}`}
              onClick={() => onSelectSlide(idx)}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                isCurrent ? 'w-4 bg-[#4e9f45]' : 'w-1.5 bg-[#3d424d] hover:bg-[#646b7a]'
              }`}
            />
          );
        })}
      </div>
    </section>
  );
};
